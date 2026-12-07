import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const {
  obtenerEstadisticasGenerales,
  obtenerIngresosResumen,
  obtenerTendenciaPedidos,
  obtenerPlatillosTop,
  obtenerAlertasPedidos,
  obtenerMesasOcupadas,
  obtenerResumenDashboard
} = await import('../services/dashboard-admin.service.js');

const desde = '2026-12-01';
const hasta = '2026-12-07';

beforeEach(() => {
  jest.resetAllMocks();
});

describe('MANGATA - Panel administrativo', () => {

  test('01 - Obtener estadisticas generales', async () => {
    query
      .mockResolvedValueOnce([[{
        pedidos_completados: '10',
        pedidos_cancelados: '2',
        pedidos_en_proceso: '3',
        promedio_demora_preparacion_min: '15.5'
      }]])
      .mockResolvedValueOnce([[{
        mesas_ocupadas: '3',
        mesas_libres: '8',
        mesas_inactivas: '1'
      }]]);

    expect(await obtenerEstadisticasGenerales({}))
      .toEqual({
        pedidos_completados: 10,
        pedidos_cancelados: 2,
        pedidos_en_proceso: 3,
        promedio_demora_preparacion_min: 15.5,
        mesas_ocupadas: 3,
        mesas_libres: 8,
        mesas_inactivas: 1
      });
  });

  test('02 - Estadisticas sin actividad', async () => {
    query
      .mockResolvedValueOnce([[{
        promedio_demora_preparacion_min: null
      }]])
      .mockResolvedValueOnce([[]]);

    const resultado = await obtenerEstadisticasGenerales({});

    expect(resultado.pedidos_completados).toBe(0);
    expect(resultado.mesas_libres).toBe(0);
    expect(resultado.promedio_demora_preparacion_min).toBe(0);
  });

  test('03 - Consultar estadisticas del dia actual', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]]);

    await obtenerEstadisticasGenerales({});

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('CURDATE()'),
      []
    );
  });

  test('04 - Filtrar estadisticas por fecha inicial', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]]);

    await obtenerEstadisticasGenerales({ desde });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('DATE(p.created_at) >= ?'),
      [desde]
    );
  });

  test('05 - Filtrar estadisticas por fecha final', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]]);

    await obtenerEstadisticasGenerales({ hasta });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('DATE(p.created_at) <= ?'),
      [hasta]
    );
  });

  test('06 - Filtrar estadisticas por rango completo', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]]);

    await obtenerEstadisticasGenerales({ desde, hasta });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'DATE(p.created_at) >= ? AND DATE(p.created_at) <= ?'
      ),
      [desde, hasta]
    );
  });

  test('07 - Obtener ingresos y ticket promedio', async () => {
    query.mockResolvedValueOnce([[{
      ingresos_totales: '200000',
      pedidos_pagados: '10',
      ticket_promedio: '20000'
    }]]);

    expect(await obtenerIngresosResumen({}))
      .toEqual({
        ingresos_totales: 200000,
        pedidos_pagados: 10,
        ticket_promedio: 20000
      });
  });

  test('08 - Obtener ingresos sin ventas', async () => {
    query.mockResolvedValueOnce([[{
      ingresos_totales: null,
      pedidos_pagados: 0,
      ticket_promedio: null
    }]]);

    expect(await obtenerIngresosResumen({}))
      .toEqual({
        ingresos_totales: 0,
        pedidos_pagados: 0,
        ticket_promedio: 0
      });
  });

  test('09 - Contabilizar solamente pedidos pagados', async () => {
    query.mockResolvedValueOnce([[]]);

    await obtenerIngresosResumen({ desde, hasta });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("ep.nombre = 'PAGADO'"),
      [desde, hasta]
    );
  });

  test('10 - Obtener tendencia de pedidos', async () => {
    query.mockResolvedValueOnce([[{
      fecha: desde,
      completados: '5',
      cancelados: '1',
      en_proceso: '2',
      total: '8'
    }]]);

    expect(await obtenerTendenciaPedidos({}))
      .toEqual([{
        fecha: desde,
        completados: 5,
        cancelados: 1,
        en_proceso: 2,
        total: 8
      }]);
  });

  test('11 - Tendencia sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerTendenciaPedidos({}))
      .toEqual([]);
  });

  test('12 - Tendencia con valores nulos', async () => {
    query.mockResolvedValueOnce([[{
      fecha: desde,
      completados: null,
      cancelados: null,
      en_proceso: null,
      total: null
    }]]);

    const resultado = await obtenerTendenciaPedidos({});

    expect(resultado[0].total).toBe(0);
    expect(resultado[0].completados).toBe(0);
    expect(resultado[0].cancelados).toBe(0);
    expect(resultado[0].en_proceso).toBe(0);
  });

  test('13 - Obtener platillos mas vendidos', async () => {
    query.mockResolvedValueOnce([[{
      platillo_id: '27',
      platillo_nombre: 'Perro caliente',
      cantidad_vendida: '10',
      ingresos_generados: '150000'
    }]]);

    expect(await obtenerPlatillosTop({}))
      .toEqual([{
        platillo_id: 27,
        platillo_nombre: 'Perro caliente',
        cantidad_vendida: 10,
        ingresos_generados: 150000
      }]);
  });

  test.each([
    [0, 1],
    [-5, 1],
    [100, 50],
    [15, 15],
    [NaN, 10]
  ])('14 - Validar limite de platillos %s', async (limit, esperado) => {
    query.mockResolvedValueOnce([[]]);

    await obtenerPlatillosTop({ limit });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(`LIMIT ${esperado}`),
      []
    );
  });

  test('15 - Platillos con ventas nulas', async () => {
    query.mockResolvedValueOnce([[{
      platillo_id: 1,
      platillo_nombre: 'Jugo',
      cantidad_vendida: null,
      ingresos_generados: null
    }]]);

    const resultado = await obtenerPlatillosTop({});

    expect(resultado[0].cantidad_vendida).toBe(0);
    expect(resultado[0].ingresos_generados).toBe(0);
  });

  test('16 - Obtener alertas de pedidos demorados', async () => {
    query.mockResolvedValueOnce([[{
      id: '13',
      mesa_id: '1',
      mesa_numero: '1',
      usuario_id: '4',
      estado: 'COCINANDO',
      total: '20000',
      created_at: desde,
      minutos_abierto: '45'
    }]]);

    const resultado = await obtenerAlertasPedidos({});

    expect(resultado[0].id).toBe(13);
    expect(resultado[0].mesa_id).toBe(1);
    expect(resultado[0].mesa_numero).toBe(1);
    expect(resultado[0].usuario_id).toBe(4);
    expect(resultado[0].total).toBe(20000);
    expect(resultado[0].minutos_abierto).toBe(45);
  });

  test.each([
    [0, 1],
    [-10, 1],
    [45, 45],
    [NaN, 30]
  ])('17 - Validar minutos de alerta %s', async (minutos, esperado) => {
    query.mockResolvedValueOnce([[]]);

    await obtenerAlertasPedidos({ minutos });

    expect(query).toHaveBeenCalledWith(
      expect.any(String),
      [esperado]
    );
  });

  test.each([
    [0, 1],
    [200, 100],
    [15, 15],
    [NaN, 20]
  ])('18 - Validar limite de alertas %s', async (limit, esperado) => {
    query.mockResolvedValueOnce([[]]);

    await obtenerAlertasPedidos({ limit });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(`LIMIT ${esperado}`),
      [30]
    );
  });

  test('19 - Filtrar alertas por fechas', async () => {
    query.mockResolvedValueOnce([[]]);

    await obtenerAlertasPedidos({
      desde,
      hasta,
      minutos: 40
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('AND DATE(p.created_at) >= ?'),
      [40, desde, hasta]
    );
  });

  test('20 - Alertas con valores nulos', async () => {
    query.mockResolvedValueOnce([[{
      id: 1,
      mesa_id: 1,
      mesa_numero: 1,
      usuario_id: 4,
      total: null,
      minutos_abierto: null
    }]]);

    const resultado = await obtenerAlertasPedidos({});

    expect(resultado[0].total).toBe(0);
    expect(resultado[0].minutos_abierto).toBe(0);
  });

  test('21 - Consultar mesas ocupadas', async () => {
    query.mockResolvedValueOnce([[{
      id: '1',
      numero: '1',
      estado: 'OCUPADA',
      activa: '1',
      pedido_id: '13',
      pedido_estado: 'COCINANDO',
      pedido_total: '20000',
      pedido_created_at: desde,
      minutos_desde_apertura: '10'
    }]]);

    const resultado = await obtenerMesasOcupadas();

    expect(resultado[0].activa).toBe(true);
    expect(resultado[0].pedido_id).toBe(13);
    expect(resultado[0].pedido_total).toBe(20000);
    expect(resultado[0].minutos_desde_apertura).toBe(10);
  });

  test('22 - Mesa ocupada sin pedido asociado', async () => {
    query.mockResolvedValueOnce([[{
      id: 1,
      numero: 1,
      estado: 'OCUPADA',
      activa: 1,
      pedido_id: null,
      pedido_estado: null,
      pedido_total: null,
      pedido_created_at: null,
      minutos_desde_apertura: null
    }]]);

    const resultado = await obtenerMesasOcupadas();

    expect(resultado[0].pedido_id).toBeNull();
    expect(resultado[0].pedido_estado).toBeNull();
    expect(resultado[0].pedido_total).toBeNull();
    expect(resultado[0].pedido_created_at).toBeNull();
    expect(resultado[0].minutos_desde_apertura).toBeNull();
  });

  test('23 - Consultar sin mesas ocupadas', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerMesasOcupadas()).toEqual([]);
  });

  test('24 - Obtener resumen completo del dashboard', async () => {
    query.mockImplementation(async (sql) => {
      if (sql.includes('AS pedidos_completados')) {
        return [[{
          pedidos_completados: 10,
          promedio_demora_preparacion_min: 15
        }]];
      }

      if (sql.includes('AS mesas_ocupadas')) {
        return [[{ mesas_ocupadas: 3, mesas_libres: 9 }]];
      }

      if (sql.includes('AS ingresos_totales')) {
        return [[{
          ingresos_totales: 200000,
          pedidos_pagados: 10,
          ticket_promedio: 20000
        }]];
      }

      return [[]];
    });

    const resultado = await obtenerResumenDashboard({
      desde,
      hasta
    });

    expect(resultado.rango).toEqual({ desde, hasta });
    expect(resultado.estadisticas.pedidos_completados).toBe(10);
    expect(resultado.ingresos.ingresos_totales).toBe(200000);
    expect(resultado.tendencia_pedidos).toEqual([]);
    expect(resultado.platillos_top).toEqual([]);
    expect(resultado.alertas_pedidos).toEqual([]);
    expect(query).toHaveBeenCalledTimes(6);
  });

  test('25 - Obtener resumen sin rango de fechas', async () => {
    query.mockResolvedValue([[]]);

    const resultado = await obtenerResumenDashboard({});

    expect(resultado.rango).toEqual({
      desde: null,
      hasta: null
    });
  });

  test('26 - Manejar error de base de datos', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(obtenerIngresosResumen({}))
      .rejects.toThrow('Error SQL');
  });

});

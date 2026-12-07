import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const servicios = {
  obtenerEstadisticasGenerales: jest.fn(),
  obtenerIngresosResumen: jest.fn(),
  obtenerTendenciaPedidos: jest.fn(),
  obtenerPlatillosTop: jest.fn(),
  obtenerAlertasPedidos: jest.fn(),
  obtenerResumenDashboard: jest.fn(),
  obtenerMesasOcupadas: jest.fn()
};

const validationResult = jest.fn();

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/dashboard-admin.service.js',
  () => servicios
);

const controlador = await import(
  '../controllers/dashboard-admin.controller.js'
);

let req;
let res;

beforeEach(() => {
  jest.resetAllMocks();

  req = { query: {} };

  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };

  validationResult.mockReturnValue({
    isEmpty: () => true,
    array: () => []
  });
});

const casos = [
  ['obtenerEstadisticas', 'obtenerEstadisticasGenerales'],
  ['obtenerIngresos', 'obtenerIngresosResumen'],
  ['obtenerTendenciaPedidos', 'obtenerTendenciaPedidos'],
  ['obtenerPlatillosTop', 'obtenerPlatillosTop'],
  ['obtenerAlertasPedidos', 'obtenerAlertasPedidos'],
  ['obtenerResumenDashboard', 'obtenerResumenDashboard'],
  ['obtenerMesasOcupadas', 'obtenerMesasOcupadas']
];

describe('MANGATA - Controlador administrativo', () => {

  test.each(casos)(
    '01 - Respuesta exitosa HTTP 200: %s',
    async (nombre, servicio) => {

      const datos = { resultado: 10 };

      servicios[servicio].mockResolvedValue(datos);

      await controlador[nombre](req, res);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        exito: true,
        datos
      });

      expect(servicios[servicio]).toHaveBeenCalledTimes(1);
    }
  );

  test.each(casos.slice(0, 6))(
    '02 - Rechazar datos invalidos HTTP 400: %s',
    async (nombre, servicio) => {

      const errores = [
        { msg: 'Parametro invalido' }
      ];

      validationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => errores
      });

      await controlador[nombre](req, res);

      expect(res.status).toHaveBeenCalledWith(400);

      expect(res.json).toHaveBeenCalledWith({
        exito: false,
        errores
      });

      expect(servicios[servicio]).not.toHaveBeenCalled();
    }
  );

  test.each(casos)(
    '03 - Manejar error HTTP 500: %s',
    async (nombre, servicio) => {

      servicios[servicio].mockRejectedValue(
        new Error('Error simulado')
      );

      await controlador[nombre](req, res);

      expect(res.status).toHaveBeenCalledWith(500);

      expect(res.json).toHaveBeenCalledWith({
        exito: false,
        error: 'Error simulado'
      });
    }
  );

  test('04 - Enviar rango de fechas al servicio', async () => {

    req.query = {
      desde: '2026-12-01',
      hasta: '2026-12-07'
    };

    servicios.obtenerEstadisticasGenerales
      .mockResolvedValue({});

    await controlador.obtenerEstadisticas(req, res);

    expect(servicios.obtenerEstadisticasGenerales)
      .toHaveBeenCalledWith({
        desde: '2026-12-01',
        hasta: '2026-12-07'
      });
  });

  test('05 - Convertir limite de platillos a numero', async () => {

    req.query.limit = '15';

    servicios.obtenerPlatillosTop.mockResolvedValue([]);

    await controlador.obtenerPlatillosTop(req, res);

    expect(servicios.obtenerPlatillosTop)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        limit: 15
      });
  });

  test('06 - Aplicar limite predeterminado', async () => {

    req.query.limit = 'invalido';

    servicios.obtenerPlatillosTop.mockResolvedValue([]);

    await controlador.obtenerPlatillosTop(req, res);

    expect(servicios.obtenerPlatillosTop)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        limit: 10
      });
  });

  test('07 - Convertir parametros de alertas', async () => {

    req.query = {
      minutos: '45',
      limit: '12'
    };

    servicios.obtenerAlertasPedidos.mockResolvedValue([]);

    await controlador.obtenerAlertasPedidos(req, res);

    expect(servicios.obtenerAlertasPedidos)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        minutos: 45,
        limit: 12
      });
  });

  test('08 - Aplicar valores predeterminados de alertas', async () => {

    servicios.obtenerAlertasPedidos.mockResolvedValue([]);

    await controlador.obtenerAlertasPedidos(req, res);

    expect(servicios.obtenerAlertasPedidos)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        minutos: 30,
        limit: 20
      });
  });

  test('09 - Convertir parametros del resumen', async () => {

    req.query = {
      top_limit: '5',
      alertas_minutos: '40',
      alertas_limit: '15'
    };

    servicios.obtenerResumenDashboard.mockResolvedValue({});

    await controlador.obtenerResumenDashboard(req, res);

    expect(servicios.obtenerResumenDashboard)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        topLimit: 5,
        alertasMinutos: 40,
        alertasLimit: 15
      });
  });

  test('10 - Aplicar valores predeterminados del resumen', async () => {

    servicios.obtenerResumenDashboard.mockResolvedValue({});

    await controlador.obtenerResumenDashboard(req, res);

    expect(servicios.obtenerResumenDashboard)
      .toHaveBeenCalledWith({
        desde: undefined,
        hasta: undefined,
        topLimit: 10,
        alertasMinutos: 30,
        alertasLimit: 20
      });
  });

});

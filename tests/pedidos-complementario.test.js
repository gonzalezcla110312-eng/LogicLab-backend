import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

const connection = {
  query: jest.fn(),
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn()
};

const getConnection = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query, getConnection }
}));

const servicio = await import('../services/pedidos.service.js');

const pedido = {
  id: 1,
  mesa_id: 2,
  estado_id: 1,
  estado: 'PENDIENTE',
  total: 30000
};

const detalle = {
  id: 1,
  pedido_id: 1,
  platillo_id: 3,
  cantidad: 2,
  precio_unitario: 15000,
  subtotal: 30000
};

const items = [
  { platillo_id: 3, cantidad: 2 }
];

beforeEach(() => {
  jest.resetAllMocks();
  getConnection.mockResolvedValue(connection);
  connection.query.mockResolvedValue([[]]);
});

describe('MANGATA - Pruebas complementarias de pedidos', () => {

  test('01 - Consultar pedido existente por ID', async () => {
    connection.query
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[detalle]]);

    expect(await servicio.obtenerPedidoPorId(1))
      .toEqual({ ...pedido, detalles: [detalle] });

    expect(connection.release).toHaveBeenCalled();
  });

  test('02 - Consultar pedido inexistente', async () => {
    connection.query.mockResolvedValueOnce([[]]);

    expect(await servicio.obtenerPedidoPorId(999))
      .toBeNull();

    expect(connection.release).toHaveBeenCalled();
  });

  test('03 - Consultar pedido activo de una mesa', async () => {
    query.mockResolvedValueOnce([[{ id: 1 }]]);

    connection.query
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[detalle]]);

    expect(await servicio.obtenerPedidoActivoPorMesa(2))
      .toEqual({ ...pedido, detalles: [detalle] });

    expect(connection.release).toHaveBeenCalled();
  });

  test('04 - Listar pedidos activos en cocina', async () => {
    query
      .mockResolvedValueOnce([[
        { ...pedido, minutos_transcurridos: '12' },
        { id: 2, minutos_transcurridos: null }
      ]])
      .mockResolvedValueOnce([[detalle, { ...detalle, id: 2 }]]);

    const resultado = await servicio.listarPedidosActivosCocina();

    expect(resultado[0].minutos_transcurridos).toBe(12);
    expect(resultado[0].detalles).toHaveLength(2);
    expect(resultado[1].minutos_transcurridos).toBe(0);
    expect(resultado[1].detalles).toEqual([]);
  });

  test('05 - Consultar pedidos listos sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await servicio.listarPedidosListosParaRecoger())
      .toEqual([]);
  });

  test('06 - Agrupar detalles de pedidos listos', async () => {
    query
      .mockResolvedValueOnce([[
        { ...pedido, minutos_transcurridos: null },
        { id: 2 }
      ]])
      .mockResolvedValueOnce([[detalle, { ...detalle, id: 2 }]]);

    const resultado = await servicio.listarPedidosListosParaRecoger();

    expect(resultado[0].detalles).toHaveLength(2);
    expect(resultado[1].detalles).toEqual([]);
    expect(resultado[0].minutos_transcurridos).toBe(0);
  });

  test('07 - Actualizar pedido pendiente correctamente', async () => {
    connection.query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[{ id: 3, precio: 15000, activo: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[detalle]]);

    const resultado = await servicio.actualizarPedidoActivo(1, items);

    expect(resultado.detalles).toEqual([detalle]);

    expect(connection.query).toHaveBeenCalledWith(
      'UPDATE pedidos SET total = ? WHERE id = ?',
      [30000, 1]
    );

    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('08 - Actualizar pedido inexistente', async () => {
    connection.query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[]]);

    expect(await servicio.actualizarPedidoActivo(999, items))
      .toBeNull();

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test.each([[], null, undefined])(
    '09 - Rechazar pedido sin items: %j',
    async datos => {

    connection.query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[pedido]]);

    await expect(
      servicio.actualizarPedidoActivo(1, datos)
    ).rejects.toThrow('Debe enviar al menos un item');

    expect(connection.rollback).toHaveBeenCalled();
  });

  test.each([
    [[]],
    [[{ id: 3, precio: 15000, activo: 0 }]]
  ])('10 - Rechazar platillo no disponible: %j', async filas => {

    connection.query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([filas]);

    await expect(
      servicio.actualizarPedidoActivo(1, items)
    ).rejects.toThrow('El platillo 3 no existe o');

    expect(connection.rollback).toHaveBeenCalled();
  });

  test('11 - Actualizar pedido en esquema anterior', async () => {
    connection.query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[{ id: 3, precio: 15000 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([[detalle]]);

    await servicio.actualizarPedidoActivo(1, [
      { ...items[0], notas: 'Sin cebolla' }
    ]);

    expect(connection.query).toHaveBeenCalledWith(
      'SELECT id, precio FROM platillos WHERE id = ?',
      [3]
    );

    expect(connection.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pedido_detalles'),
      [1, 3, 2, 15000, 30000, 'Sin cebolla']
    );

    expect(connection.commit).toHaveBeenCalled();
  });

  test.each([
    'actualizarEstadoPedido',
    'marcarPedidoEntregadoPorCocina',
    'cambiarEstadoPedidoYLiberarMesa'
  ])('12 - Rechazar estado inexistente: %s', async nombre => {

    connection.query.mockResolvedValueOnce([[]]);

    await expect(
      servicio[nombre](1, 'INVALIDO')
    ).rejects.toThrow(/no encontrado/);

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test.each([
    'actualizarEstadoPedido',
    'marcarPedidoEntregadoPorCocina',
    'cambiarEstadoPedidoYLiberarMesa'
  ])('13 - Cambiar estado de pedido inexistente: %s',
    async nombre => {

    connection.query
      .mockResolvedValueOnce([[{ id: 3 }]])
      .mockResolvedValueOnce([[]]);

    expect(await servicio[nombre](999, 'PARA_ENTREGA'))
      .toBeNull();

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test.each([
    ['actualizarEstadoPedido', 'COCINANDO'],
    ['marcarPedidoEntregadoPorCocina', 'PARA_ENTREGA'],
    ['cambiarEstadoPedidoYLiberarMesa', 'CANCELADO']
  ])('14 - Cambiar estado correctamente: %s',
    async (nombre, estado) => {

    const actualizado = { ...pedido, estado_id: 3, estado };

    connection.query
      .mockResolvedValueOnce([[{ id: 3 }]])
      .mockResolvedValueOnce([[pedido]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    if (estado === 'CANCELADO') {
      connection.query.mockResolvedValueOnce([{ affectedRows: 1 }]);
    }

    connection.query
      .mockResolvedValueOnce([[actualizado]])
      .mockResolvedValueOnce([[detalle]]);

    const resultado = await servicio[nombre](1, estado);

    expect(resultado.estado).toBe(estado);

    expect(connection.query).toHaveBeenCalledWith(
      'UPDATE pedidos SET estado_id = ? WHERE id = ?',
      [3, 1]
    );

    if (estado === 'CANCELADO') {
      expect(connection.query).toHaveBeenCalledWith(
        'UPDATE mesas SET estado = "LIBRE" WHERE id = ?',
        [2]
      );
    }

    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test.each([
    'actualizarEstadoPedido',
    'marcarPedidoEntregadoPorCocina',
    'cambiarEstadoPedidoYLiberarMesa'
  ])('15 - Conservar estado existente: %s', async nombre => {

    const actual = {
      ...pedido,
      estado_id: 3,
      estado: 'PARA_ENTREGA'
    };

    connection.query
      .mockResolvedValueOnce([[{ id: 3 }]])
      .mockResolvedValueOnce([[actual]])
      .mockResolvedValueOnce([[actual]])
      .mockResolvedValueOnce([[detalle]]);

    await servicio[nombre](1, 'PARA_ENTREGA');

    expect(connection.query).not.toHaveBeenCalledWith(
      'UPDATE pedidos SET estado_id = ? WHERE id = ?',
      expect.any(Array)
    );

    expect(connection.commit).toHaveBeenCalled();
  });

  test('16 - Impedir regresar pedido entregado a cocina', async () => {
    connection.query
      .mockResolvedValueOnce([[{ id: 3 }]])
      .mockResolvedValueOnce([[
        { ...pedido, estado: 'ENTREGADO' }
      ]]);

    await expect(
      servicio.marcarPedidoEntregadoPorCocina(1)
    ).rejects.toThrow('No se puede marcar');

    expect(connection.rollback).toHaveBeenCalled();
  });

  test.each([
    'actualizarEstadoPedido',
    'marcarPedidoEntregadoPorCocina',
    'cambiarEstadoPedidoYLiberarMesa'
  ])('17 - Revertir transaccion ante error: %s', async nombre => {

    connection.query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(
      servicio[nombre](1, 'PARA_ENTREGA')
    ).rejects.toThrow('Error SQL');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('18 - Liberar conexion ante error de consulta', async () => {
    connection.query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(
      servicio.obtenerPedidoPorId(1)
    ).rejects.toThrow('Error SQL');

    expect(connection.release).toHaveBeenCalled();
  });

});


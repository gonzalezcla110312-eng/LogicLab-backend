import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

const connection = {
  query,
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn()
};

const getConnection = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query, getConnection }
}));

const {
  crearPedidoConDetalle,
  listarPedidos,
  listarPedidosActivosCocina,
  listarPedidosListosParaRecoger,
  obtenerPedidoActivoPorMesa,
  actualizarPedidoActivo,
  marcarPedidoEntregadoPorCocina,
  cambiarEstadoPedidoYLiberarMesa
} = await import('../services/pedidos.service.js');

beforeEach(() => {
  jest.resetAllMocks();
  getConnection.mockResolvedValue(connection);
});

describe('MANGATA - Gestion de pedidos', () => {

  test('01 - Listar pedidos registrados', async () => {
    const pedidos = [{ id: 13, total: 20000 }];
    query.mockResolvedValueOnce([pedidos]);
    expect(await listarPedidos()).toEqual(pedidos);
  });

  test('02 - Cocina sin pedidos activos', async () => {
    query.mockResolvedValueOnce([[]]);
    expect(await listarPedidosActivosCocina()).toEqual([]);
  });

  test('03 - Consultar pedidos listos para entrega', async () => {
    query
      .mockResolvedValueOnce([[{
        id: 13,
        estado: 'PARA_ENTREGA',
        minutos_transcurridos: '5'
      }]])
      .mockResolvedValueOnce([[{
        pedido_id: 13,
        platillo_id: 27,
        cantidad: 1
      }]]);

    const resultado = await listarPedidosListosParaRecoger();

    expect(resultado[0].estado).toBe('PARA_ENTREGA');
    expect(resultado[0].minutos_transcurridos).toBe(5);
    expect(resultado[0].detalles).toHaveLength(1);
  });

  test('04 - Mesa sin pedido activo', async () => {
    query.mockResolvedValueOnce([[]]);
    expect(await obtenerPedidoActivoPorMesa(1)).toBeNull();
  });

  test('05 - Rechazar pedido en mesa inactiva', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 1, activa: 0 }]]);

    await expect(crearPedidoConDetalle({
      mesaId: 1,
      usuarioId: 4,
      items: []
    })).rejects.toThrow('La mesa no existe');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('06 - Impedir dos pedidos activos en una mesa', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 1, activa: 1 }]])
      .mockResolvedValueOnce([[{
        id: 13,
        estado: 'PENDIENTE'
      }]]);

    await expect(crearPedidoConDetalle({
      mesaId: 1,
      usuarioId: 4,
      items: []
    })).rejects.toThrow('La mesa ya tiene un pedido activo');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
  });

  test('07 - Impedir editar pedido en preparacion', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{
        id: 13,
        estado: 'COCINANDO'
      }]]);

    await expect(actualizarPedidoActivo(13, []))
      .rejects.toThrow('Solo se puede editar un pedido');

    expect(connection.rollback).toHaveBeenCalled();
  });

  test('08 - Impedir regresar pedido pagado a cocina', async () => {
    query
      .mockResolvedValueOnce([[{ id: 3 }]])
      .mockResolvedValueOnce([[{
        id: 13,
        estado_id: 5,
        estado: 'PAGADO'
      }]]);

    await expect(marcarPedidoEntregadoPorCocina(13))
      .rejects.toThrow('No se puede marcar');

    expect(connection.rollback).toHaveBeenCalled();
  });

  test('09 - Pagar pedido y liberar mesa', async () => {
    query
      .mockResolvedValueOnce([[{ id: 5 }]])
      .mockResolvedValueOnce([[{
        id: 13,
        mesa_id: 1,
        estado_id: 4,
        estado: 'ENTREGADO'
      }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{
        id: 13,
        estado: 'PAGADO',
        total: 20000
      }]])
      .mockResolvedValueOnce([[]]);

    const resultado =
      await cambiarEstadoPedidoYLiberarMesa(13, 'PAGADO');

    expect(resultado.estado).toBe('PAGADO');

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE mesas SET estado = "LIBRE"'),
      [1]
    );

    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('10 - Calcular total y subtotales del pedido', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 1, activa: 1 }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[{ id: 4, activo: 1 }]])
      .mockResolvedValueOnce([[{
        id: 27, precio: 15000, activo: 1
      }]])
      .mockResolvedValueOnce([[{
        id: 26, precio: 5000, activo: 1
      }]])
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ insertId: 13 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{
        id: 13, total: 35000
      }]])
      .mockResolvedValueOnce([[]]);

    await crearPedidoConDetalle({
      mesaId: 1,
      usuarioId: 4,
      items: [
        { platillo_id: 27, cantidad: 2 },
        { platillo_id: 26, cantidad: 1 }
      ]
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pedidos'),
      [1, 4, 1, 35000]
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pedido_detalles'),
      [13, 27, 2, 15000, 30000, null]
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pedido_detalles'),
      [13, 26, 1, 5000, 5000, null]
    );

    expect(connection.commit).toHaveBeenCalled();
  });

});

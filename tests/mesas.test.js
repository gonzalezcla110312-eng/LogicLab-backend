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
  listarMesas,
  crearMesa,
  actualizarMesa,
  obtenerMesaPorId,
  liberarMesa
} = await import('../services/mesas.service.js');

beforeEach(() => {
  jest.resetAllMocks();
  getConnection.mockResolvedValue(connection);
});

describe('MANGATA - Gestion de mesas', () => {

  test('01 - Listar mesas registradas', async () => {
    const mesas = [
      { id: 1, numero: 1, estado: 'LIBRE', activa: 1 }
    ];

    query.mockResolvedValueOnce([mesas]);

    expect(await listarMesas()).toEqual(mesas);
  });

  test('02 - Listar mesas sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarMesas()).toEqual([]);
  });

  test('03 - Crear mesa con estado libre por defecto', async () => {
    const mesa = { id: 13, numero: 13, estado: 'LIBRE' };

    query
      .mockResolvedValueOnce([{ insertId: 13 }])
      .mockResolvedValueOnce([[mesa]]);

    expect(await crearMesa({ numero: 13 })).toEqual(mesa);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('INSERT INTO mesas'),
      [13, 'LIBRE']
    );
  });

  test('04 - Crear mesa con estado especificado', async () => {
    const mesa = { id: 14, numero: 14, estado: 'OCUPADA' };

    query
      .mockResolvedValueOnce([{ insertId: 14 }])
      .mockResolvedValueOnce([[mesa]]);

    expect(await crearMesa({
      numero: 14,
      estado: 'OCUPADA'
    })).toEqual(mesa);
  });

  test('05 - Actualizar mesa existente', async () => {
    const mesa = {
      id: 1,
      numero: 2,
      estado: 'LIBRE',
      activa: 1
    };

    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[mesa]]);

    expect(await actualizarMesa(1, {
      numero: 2,
      estado: 'LIBRE',
      activa: 1
    })).toEqual(mesa);
  });

  test('06 - Actualizar mesa inexistente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await actualizarMesa(999, {
      numero: 99,
      estado: 'LIBRE',
      activa: 1
    })).toBeNull();
  });

  test('07 - Consultar mesa existente', async () => {
    const mesa = { id: 1, numero: 1, estado: 'LIBRE' };

    query.mockResolvedValueOnce([[mesa]]);

    expect(await obtenerMesaPorId(1)).toEqual(mesa);
  });

  test('08 - Consultar mesa inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerMesaPorId(999)).toBeNull();
  });

  test('09 - Impedir liberar mesa inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await liberarMesa(999)).toBeNull();

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('10 - Impedir liberar mesa inactiva', async () => {
    query.mockResolvedValueOnce([[{
      id: 1,
      activa: 0
    }]]);

    await expect(liberarMesa(1))
      .rejects.toThrow('No se puede liberar una mesa inactiva');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('11 - Impedir liberar mesa con pedido abierto', async () => {
    query
      .mockResolvedValueOnce([[{
        id: 1,
        activa: 1,
        estado: 'OCUPADA'
      }]])
      .mockResolvedValueOnce([[{ id: 13 }]]);

    await expect(liberarMesa(1))
      .rejects.toThrow('tiene un pedido ABIERTO');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
  });

  test('12 - Liberar mesa correctamente', async () => {
    const mesa = {
      id: 1,
      numero: 1,
      estado: 'LIBRE',
      activa: 1
    };

    query
      .mockResolvedValueOnce([[{
        id: 1,
        activa: 1,
        estado: 'OCUPADA'
      }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[mesa]]);

    expect(await liberarMesa(1)).toEqual(mesa);

    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('13 - Manejar error durante la transaccion', async () => {
    query.mockRejectedValueOnce(
      new Error('Error de base de datos')
    );

    await expect(liberarMesa(1))
      .rejects.toThrow('Error de base de datos');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

});

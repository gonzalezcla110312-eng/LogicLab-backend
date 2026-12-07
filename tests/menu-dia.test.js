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
  upsertMenuDia,
  obtenerMenuDiaPorFecha,
  listarMenusDia,
  limpiarMenusDia
} = await import('../services/menu-dia.service.js');

const fecha = '2026-12-04';

const menu = {
  id: 1,
  fecha,
  publicado: '1',
  created_by: 1
};

const plato = {
  id: 1,
  orden: 1,
  platillo_id: 27,
  nombre: 'Perro caliente',
  precio: 15000
};

beforeEach(() => {
  jest.resetAllMocks();
  getConnection.mockResolvedValue(connection);
});

describe('MANGATA - Menu del dia', () => {

  test('01 - Crear menu publicado correctamente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 27, activo: 1 }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[menu]])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await upsertMenuDia({
      fecha,
      createdBy: 1,
      items: [{ platillo_id: 27 }]
    });

    expect(resultado.accion).toBe('created');
    expect(resultado.publicado).toBe(1);
    expect(resultado.items).toHaveLength(1);
    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('02 - Actualizar menu existente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 27, activo: 1 }]])
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[menu]])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await upsertMenuDia({
      fecha,
      items: [{ platillo_id: 27, orden: 2 }]
    });

    expect(resultado.accion).toBe('updated');

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM menu_dia_items'),
      [1]
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO menu_dia_items'),
      [1, 27, 2]
    );

    expect(connection.commit).toHaveBeenCalled();
  });

  test('03 - Rechazar platillo inexistente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[]]);

    await expect(upsertMenuDia({
      fecha,
      items: [{ platillo_id: 999 }]
    })).rejects.toThrow('Uno o mas platillos no existen');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('04 - Rechazar platillo inactivo', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[{ id: 27, activo: 0 }]]);

    await expect(upsertMenuDia({
      fecha,
      items: [{ platillo_id: 27 }]
    })).rejects.toThrow('El platillo 27 no esta activo');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
  });

  test('05 - Compatibilidad con esquema anterior', async () => {
    query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([[{ id: 27 }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[menu]])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await upsertMenuDia({
      fecha,
      items: [{ platillo_id: 27 }]
    });

    expect(resultado.accion).toBe('created');
    expect(connection.commit).toHaveBeenCalled();
  });

  test('06 - Consultar menu por fecha', async () => {
    query
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[menu]])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await obtenerMenuDiaPorFecha(fecha);

    expect(resultado.id).toBe(1);
    expect(resultado.items).toHaveLength(1);
  });

  test('07 - Consultar solamente menus publicados', async () => {
    query
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[menu]])
      .mockResolvedValueOnce([[plato]]);

    await obtenerMenuDiaPorFecha(fecha, {
      soloPublicados: true
    });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('AND publicado = 1'),
      [fecha]
    );
  });

  test('08 - Consultar menu inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerMenuDiaPorFecha(fecha))
      .toBeNull();

    expect(connection.release).toHaveBeenCalled();
  });

  test('09 - Consultar menu eliminado', async () => {
    query
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[]]);

    expect(await obtenerMenuDiaPorFecha(fecha))
      .toBeNull();
  });

  test('10 - Listar menus sin filtros', async () => {
    query.mockResolvedValueOnce([[{
      ...menu,
      total_items: '3'
    }]]);

    const resultado = await listarMenusDia({});

    expect(resultado[0].publicado).toBe(1);
    expect(resultado[0].total_items).toBe(3);
  });

  test('11 - Filtrar menus por rango de fechas', async () => {
    query.mockResolvedValueOnce([[]]);

    await listarMenusDia({
      desde: '2026-12-01',
      hasta: fecha,
      soloPublicados: true
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'WHERE m.fecha >= ? AND m.fecha <= ? AND m.publicado = 1'
      ),
      ['2026-12-01', fecha]
    );
  });

  test('12 - Listar menus sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarMenusDia({})).toEqual([]);
  });

  test('13 - Limpiar menus sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await limpiarMenusDia({})).toEqual({
      eliminados: 0,
      rango: { desde: null, hasta: null }
    });

    expect(connection.commit).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('14 - Eliminar menus por rango de fechas', async () => {
    query
      .mockResolvedValueOnce([[{ id: 1 }, { id: 2 }]])
      .mockResolvedValueOnce([{ affectedRows: 4 }])
      .mockResolvedValueOnce([{ affectedRows: 2 }]);

    const resultado = await limpiarMenusDia({
      desde: '2026-12-01',
      hasta: fecha
    });

    expect(resultado.eliminados).toBe(2);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM menu_dia_items'),
      [1, 2]
    );

    expect(connection.commit).toHaveBeenCalled();
  });

  test('15 - Limpiar todos los menus simulados', async () => {
    query
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 2 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const resultado = await limpiarMenusDia({});

    expect(resultado.eliminados).toBe(1);
    expect(connection.commit).toHaveBeenCalled();
  });

  test('16 - Manejar error durante eliminacion', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(limpiarMenusDia({}))
      .rejects.toThrow('Error SQL');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('17 - Manejar error durante consulta', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(obtenerMenuDiaPorFecha(fecha))
      .rejects.toThrow('Error SQL');

    expect(connection.release).toHaveBeenCalled();
  });

});

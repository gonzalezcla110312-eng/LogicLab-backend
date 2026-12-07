import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const { listarCategorias } =
  await import('../services/categorias.service.js');

const { obtenerTodos, obtenerPorNombre } =
  await import('../services/roles.service.js');

const { listarTiposDocumento } =
  await import('../services/tipo-documento.service.js');

beforeEach(() => {
  jest.resetAllMocks();
});

describe('MANGATA - Categorias', () => {

  test('01 - Listar categorias registradas', async () => {
    const categorias = [
      { id: 1, nombre: 'Carta Corriente' },
      { id: 2, nombre: 'Comida Rapida' },
      { id: 3, nombre: 'Carta Especial' },
      { id: 4, nombre: 'Bebidas' }
    ];

    query.mockResolvedValueOnce([categorias]);

    expect(await listarCategorias()).toEqual(categorias);

    expect(query).toHaveBeenCalledWith(
      'SELECT id, nombre FROM categorias ORDER BY id'
    );
  });

  test('02 - Listar categorias sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarCategorias()).toEqual([]);
  });

  test('03 - Manejar error de categorias', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(listarCategorias())
      .rejects.toThrow('Error SQL');
  });

});

describe('MANGATA - Roles de usuario', () => {

  test('04 - Listar roles registrados', async () => {
    const roles = [
      { id: 1, nombre: 'admin' },
      { id: 3, nombre: 'cocinero' },
      { id: 2, nombre: 'mesero' }
    ];

    query.mockResolvedValueOnce([roles]);

    expect(await obtenerTodos()).toEqual(roles);

    expect(query).toHaveBeenCalledWith(
      'SELECT id, nombre FROM roles ORDER BY nombre'
    );
  });

  test('05 - Listar roles sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerTodos()).toEqual([]);
  });

  test.each([
    [1, 'admin'],
    [2, 'mesero'],
    [3, 'cocinero']
  ])('06 - Consultar rol %s - %s', async (id, nombre) => {
    const rol = { id, nombre };

    query.mockResolvedValueOnce([[rol]]);

    expect(await obtenerPorNombre(nombre)).toEqual(rol);

    expect(query).toHaveBeenCalledWith(
      'SELECT id, nombre FROM roles WHERE nombre = ?',
      [nombre]
    );
  });

  test('07 - Normalizar rol en mayusculas', async () => {
    const rol = { id: 1, nombre: 'admin' };

    query.mockResolvedValueOnce([[rol]]);

    expect(await obtenerPorNombre('ADMIN')).toEqual(rol);

    expect(query).toHaveBeenCalledWith(
      'SELECT id, nombre FROM roles WHERE nombre = ?',
      ['admin']
    );
  });

  test('08 - Consultar rol inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerPorNombre('inexistente')).toBeNull();
  });

  test('09 - Manejar error al listar roles', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(obtenerTodos())
      .rejects.toThrow('Error SQL');
  });

  test('10 - Manejar error al consultar rol', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(obtenerPorNombre('admin'))
      .rejects.toThrow('Error SQL');
  });

});

describe('MANGATA - Tipos de documento', () => {

  test('11 - Listar tipos de documento', async () => {
    const documentos = [
      {
        id: 1,
        descripcion_documento: 'CC',
        estado_documento: 'Activo'
      },
      {
        id: 2,
        descripcion_documento: 'CE',
        estado_documento: 'Activo'
      }
    ];

    query.mockResolvedValueOnce([documentos]);

    expect(await listarTiposDocumento())
      .toEqual(documentos);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('FROM tipo_documento')
    );
  });

  test('12 - Listar documentos sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarTiposDocumento()).toEqual([]);
  });

  test('13 - Verificar consulta compatible con esquema anterior',
    async () => {

    query.mockResolvedValueOnce([[]]);

    await listarTiposDocumento();

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'COALESCE(descripcion_documento, nombre)'
      )
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        "COALESCE(estado_documento, 'Activo')"
      )
    );
  });

  test('14 - Manejar error de tipos de documento', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(listarTiposDocumento())
      .rejects.toThrow('Error SQL');
  });

});

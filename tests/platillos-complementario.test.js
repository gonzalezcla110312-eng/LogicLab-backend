import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const servicio = await import('../services/platillos.service.js');

const plato = {
  id: 1,
  nombre: 'Perro caliente',
  descripcion: 'Plato de prueba',
  precio: 15000,
  categoria_id: 2,
  activo: 1
};

const datos = {
  nombre: '  Perro   caliente  ',
  descripcion: 'Plato de prueba',
  precio: 15000,
  categoriaId: 2,
  imagenUrl: '/uploads/platillos/perro.jpg',
  activo: 1
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('MANGATA - Pruebas complementarias de platillos', () => {

  test('01 - Actualizar platillo correctamente', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await servicio.actualizarPlatillo(1, datos);

    expect(resultado).toEqual(plato);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('SELECT id'),
      ['Perro caliente', 1, 1]
    );

    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('UPDATE platillos'),
      [
        'Perro caliente',
        datos.descripcion,
        datos.precio,
        datos.categoriaId,
        datos.imagenUrl,
        datos.activo,
        1
      ]
    );
  });

  test('02 - Actualizar platillo sin categoria', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[plato]]);

    await servicio.actualizarPlatillo(1, {
      ...datos,
      categoriaId: null
    });

    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('UPDATE platillos'),
      [
        'Perro caliente',
        datos.descripcion,
        datos.precio,
        null,
        datos.imagenUrl,
        datos.activo,
        1
      ]
    );
  });

  test('03 - Actualizar platillo inexistente', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);

    const resultado = await servicio.actualizarPlatillo(999, datos);

    expect(resultado).toBeNull();
    expect(query).toHaveBeenCalledTimes(2);
  });

  test('04 - Crear platillo sin datos opcionales', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([[plato]]);

    await servicio.crearPlatillo({
      nombre: 'Perro caliente',
      precio: 15000
    });

    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO platillos'),
      ['Perro caliente', null, 15000, null, null]
    );
  });

  test('05 - Rechazar nombre indefinido', async () => {
    await expect(
      servicio.crearPlatillo({
        precio: 15000
      })
    ).rejects.toThrow('Debes ingresar el nombre del plato.');

    expect(query).not.toHaveBeenCalled();
  });

  test('06 - Manejar error durante actualizacion', async () => {
    query
      .mockResolvedValueOnce([[]])
      .mockRejectedValueOnce(new Error('Error SQL'));

    await expect(
      servicio.actualizarPlatillo(1, datos)
    ).rejects.toThrow('Error SQL');
  });

  test('07 - Listar catalogo sin platillos', async () => {
    query.mockResolvedValue([[]]);

    expect(await servicio.listarPlatillos()).toEqual([]);
  });

  test('08 - Rechazar nombre compuesto solo por espacios', async () => {
    await expect(
      servicio.actualizarPlatillo(1, {
        ...datos,
        nombre: '    '
      })
    ).rejects.toThrow('Debes ingresar el nombre del plato.');

    expect(query).not.toHaveBeenCalled();
  });

});

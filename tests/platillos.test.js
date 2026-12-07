import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const {
  listarPlatillos,
  crearPlatillo,
  actualizarPlatillo,
  obtenerPlatilloPorId,
  eliminarPlatillo
} = await import('../services/platillos.service.js');

beforeEach(() => {
  query.mockReset();
});

describe('MANGATA - Gestion de platillos', () => {

  test('01 - Listar platillos activos', async () => {
    const platos = [
      { id: 1, nombre: 'Hamburguesa', precio: 15000 }
    ];

    query.mockResolvedValueOnce([platos]);

    expect(await listarPlatillos()).toEqual(platos);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('p.activo = 1')
    );
  });

  test('02 - Rechazar nombre vacio', async () => {
    await expect(
      crearPlatillo({ nombre: '   ', precio: 15000 })
    ).rejects.toThrow('Debes ingresar el nombre del plato.');

    expect(query).not.toHaveBeenCalled();
  });

  test('03 - Impedir platillos duplicados', async () => {
    query.mockResolvedValueOnce([[{ id: 1 }]]);

    await expect(
      crearPlatillo({ nombre: 'Hamburguesa', precio: 15000 })
    ).rejects.toThrow('Este plato ya se encuentra registrado');

    expect(query).toHaveBeenCalledTimes(1);
  });

  test('04 - Crear platillo correctamente', async () => {
    const plato = {
      id: 10,
      nombre: 'Jugo natural',
      precio: 5000
    };

    query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 10 }])
      .mockResolvedValueOnce([[plato]]);

    const resultado = await crearPlatillo({
      nombre: '  Jugo   natural  ',
      precio: 5000,
      categoriaId: 4
    });

    expect(resultado).toEqual(plato);
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO platillos'),
      ['Jugo natural', null, 5000, 4, null]
    );
  });

  test('05 - Consultar platillo existente', async () => {
    const plato = { id: 1, nombre: 'Hamburguesa' };

    query.mockResolvedValueOnce([[plato]]);

    expect(await obtenerPlatilloPorId(1)).toEqual(plato);
  });

  test('06 - Consultar platillo inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerPlatilloPorId(999)).toBeNull();
  });

  test('07 - Eliminar platillo mediante desactivacion', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await eliminarPlatillo(1)).toBe(true);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET activo = 0'),
      [1]
    );
  });

  test('08 - Eliminar platillo inexistente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await eliminarPlatillo(999)).toBe(false);
  });

  test('09 - Rechazar actualizacion de platillo duplicado', async () => {
    query.mockResolvedValueOnce([[{ id: 2 }]]);

    await expect(
      actualizarPlatillo(1, {
        nombre: 'Hamburguesa',
        precio: 18000
      })
    ).rejects.toThrow('Este plato ya se encuentra registrado');
  });

  test('10 - Manejar error de base de datos', async () => {
    query.mockRejectedValueOnce(
      new Error('Error de conexion')
    );

    await expect(listarPlatillos())
      .rejects.toThrow('Error de conexion');
  });

});

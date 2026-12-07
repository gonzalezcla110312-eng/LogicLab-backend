import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const servicios = {
  listarPlatillos: jest.fn(),
  crearPlatillo: jest.fn(),
  obtenerPlatilloPorId: jest.fn(),
  actualizarPlatillo: jest.fn(),
  eliminarPlatillo: jest.fn()
};

const validationResult = jest.fn();
const existsSync = jest.fn();

jest.unstable_mockModule('node:fs', () => ({
  default: { existsSync }
}));

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/platillos.service.js',
  () => servicios
);

const controlador = await import(
  '../controllers/platillos.controller.js'
);

let req;
let res;
let anterior;

beforeEach(() => {
  jest.resetAllMocks();

  req = {
    params: { id: '27' },
    body: {
      nombre: 'Perro caliente',
      descripcion: 'Producto de prueba',
      precio: '15000',
      categoria_id: '2'
    }
  };

  anterior = {
    id: 27,
    nombre: 'Perro caliente',
    descripcion: 'Descripcion anterior',
    precio: 15000,
    categoria_id: 2,
    imagen_url: '/uploads/platillos/perro.jpg',
    activo: 1
  };

  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };

  validationResult.mockReturnValue({
    isEmpty: () => true,
    array: () => []
  });

  existsSync.mockReturnValue(true);

  servicios.obtenerPlatilloPorId.mockResolvedValue(anterior);
  servicios.crearPlatillo.mockResolvedValue({ id: 27 });
  servicios.actualizarPlatillo.mockResolvedValue({ id: 27 });
  servicios.eliminarPlatillo.mockResolvedValue(true);
});

describe('MANGATA - Controlador de platillos', () => {

  test('01 - Listar platillos correctamente', async () => {
    servicios.listarPlatillos.mockResolvedValue([anterior]);

    await controlador.listarPlatillos(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: [anterior]
    });
  });

  test('02 - Listar catalogo vacio', async () => {
    servicios.listarPlatillos.mockResolvedValue([]);

    await controlador.listarPlatillos(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: []
    });
  });

  test.each([
    'crearPlatillo',
    'actualizarPlatillo',
    'eliminarPlatillo'
  ])('03 - Rechazar datos invalidos: %s', async nombre => {

    const errores = [{ msg: 'Dato invalido' }];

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

    expect(servicios[nombre]).not.toHaveBeenCalled();
  });

  test('04 - Crear platillo sin imagen', async () => {

    await controlador.crearPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(201);

    expect(servicios.crearPlatillo).toHaveBeenCalledWith({
      nombre: 'Perro caliente',
      descripcion: 'Producto de prueba',
      precio: 15000,
      categoriaId: 2,
      imagenUrl: null
    });
  });

  test('05 - Crear platillo sin categoria', async () => {

    delete req.body.categoria_id;

    await controlador.crearPlatillo(req, res);

    expect(servicios.crearPlatillo).toHaveBeenCalledWith(
      expect.objectContaining({ categoriaId: null })
    );
  });

  test('06 - Crear platillo con imagen nueva', async () => {

    req.file = { filename: 'nuevo.jpg' };

    await controlador.crearPlatillo(req, res);

    expect(servicios.crearPlatillo).toHaveBeenCalledWith(
      expect.objectContaining({
        imagenUrl: '/uploads/platillos/nuevo.jpg'
      })
    );
  });

  test.each([
    ['imagen_nombre', 'perro.jpg'],
    ['imagen_url', '/uploads/platillos/perro.jpg'],
    ['imagen_nombre', '  perro.jpg  '],
    ['imagen_url', 'uploads\\platillos\\perro.jpg']
  ])('07 - Resolver imagen existente: %s %s',
    async (campo, valor) => {

    req.body[campo] = valor;

    await controlador.crearPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(201);

    expect(servicios.crearPlatillo).toHaveBeenCalledWith(
      expect.objectContaining({
        imagenUrl: '/uploads/platillos/perro.jpg'
      })
    );
  });

  test.each(['   ', 123])(
    '08 - Procesar imagen no valida: %s',
    async valor => {

    req.body.imagen_nombre = valor;

    await controlador.crearPlatillo(req, res);

    expect(servicios.crearPlatillo).toHaveBeenCalledWith(
      expect.objectContaining({ imagenUrl: null })
    );
  });

  test('09 - Rechazar imagen inexistente', async () => {

    req.body.imagen_nombre = 'inexistente.jpg';
    existsSync.mockReturnValue(false);

    await controlador.crearPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: expect.stringContaining('no existe')
    });

    expect(servicios.crearPlatillo).not.toHaveBeenCalled();
  });

  test('10 - Actualizar platillo correctamente', async () => {

    await controlador.actualizarPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(servicios.actualizarPlatillo).toHaveBeenCalledWith(
      27,
      {
        nombre: 'Perro caliente',
        descripcion: 'Producto de prueba',
        precio: 15000,
        categoriaId: 2,
        imagenUrl: anterior.imagen_url,
        activo: 1
      }
    );
  });

  test('11 - Conservar datos anteriores', async () => {

    req.body = {};

    await controlador.actualizarPlatillo(req, res);

    expect(servicios.actualizarPlatillo).toHaveBeenCalledWith(
      27,
      {
        nombre: anterior.nombre,
        descripcion: anterior.descripcion,
        precio: anterior.precio,
        categoriaId: anterior.categoria_id,
        imagenUrl: anterior.imagen_url,
        activo: 1
      }
    );
  });

  test('12 - Actualizar imagen mediante archivo nuevo', async () => {

    req.file = { filename: 'actualizado.png' };

    await controlador.actualizarPlatillo(req, res);

    expect(servicios.actualizarPlatillo).toHaveBeenCalledWith(
      27,
      expect.objectContaining({
        imagenUrl: '/uploads/platillos/actualizado.png'
      })
    );
  });

  test.each(['imagen_nombre', 'imagen_url'])(
    '13 - Actualizar con imagen existente: %s',
    async campo => {

    req.body[campo] = 'otra.jpg';

    await controlador.actualizarPlatillo(req, res);

    expect(servicios.actualizarPlatillo).toHaveBeenCalledWith(
      27,
      expect.objectContaining({
        imagenUrl: '/uploads/platillos/otra.jpg'
      })
    );
  });

  test('14 - Rechazar actualizacion de platillo inexistente', async () => {

    servicios.obtenerPlatilloPorId.mockResolvedValue(null);

    await controlador.actualizarPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(servicios.actualizarPlatillo).not.toHaveBeenCalled();
  });

  test('15 - Rechazar actualizacion de platillo inactivo', async () => {

    servicios.obtenerPlatilloPorId.mockResolvedValue({
      ...anterior,
      activo: 0
    });

    await controlador.actualizarPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(servicios.actualizarPlatillo).not.toHaveBeenCalled();
  });

  test('16 - Actualizacion sin resultado', async () => {

    servicios.actualizarPlatillo.mockResolvedValue(null);

    await controlador.actualizarPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('17 - Eliminar platillo del catalogo', async () => {

    await controlador.eliminarPlatillo(req, res);

    expect(servicios.eliminarPlatillo).toHaveBeenCalledWith(27);
    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Producto eliminado correctamente del catálogo'
    });
  });

  test('18 - Eliminar platillo inexistente', async () => {

    servicios.eliminarPlatillo.mockResolvedValue(false);

    await controlador.eliminarPlatillo(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test.each([
    ['listarPlatillos', 500],
    ['crearPlatillo', 400],
    ['actualizarPlatillo', 400],
    ['eliminarPlatillo', 500]
  ])('19 - Manejar error del servicio: %s',
    async (nombre, codigo) => {

    servicios[nombre].mockRejectedValue(
      new Error('Error simulado')
    );

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(codigo);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Error simulado'
    });
  });

});

import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const servicios = {
  listarTipos: jest.fn(),
  listarPqrs: jest.fn(),
  obtenerPqrsPorId: jest.fn(),
  crearPqrs: jest.fn(),
  actualizarPqrs: jest.fn(),
  cambiarEstadoPqrs: jest.fn(),
  eliminarPqrs: jest.fn()
};

const validationResult = jest.fn();

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/pqrs.service.js',
  () => servicios
);

const controlador = await import(
  '../controllers/pqrs.controller.js'
);

let req;
let res;

const registro = {
  id: 1,
  estado: 'PENDIENTE'
};

beforeEach(() => {
  jest.resetAllMocks();

  req = {
    params: { id: '1' },
    query: {},
    usuario: { id: 4 },
    body: {
      id_TipoPQRSF: '1',
      nombre_cliente: ' Claus ',
      apellido_cliente: ' Gonzalez ',
      email_cliente: ' CLIENTE@EXAMPLE.COM ',
      telefono_cliente: ' 3000000000 ',
      asunto: ' Solicitud de prueba ',
      mensaje: ' Mensaje de prueba ',
      estado: 'RESUELTO',
      respuesta: ' Solicitud atendida '
    }
  };

  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };

  validationResult.mockReturnValue({
    isEmpty: () => true,
    array: () => []
  });

  servicios.obtenerPqrsPorId.mockResolvedValue(registro);
  servicios.crearPqrs.mockResolvedValue(registro);
  servicios.actualizarPqrs.mockResolvedValue(registro);
  servicios.cambiarEstadoPqrs.mockResolvedValue(registro);
  servicios.eliminarPqrs.mockResolvedValue(registro);
});

describe('MANGATA - Controlador de PQRSF', () => {

  test('01 - Listar tipos de PQRSF', async () => {

    const datos = [{ id: 1, nombre: 'Peticion' }];

    servicios.listarTipos.mockResolvedValue(datos);

    await controlador.listarTipos(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos
    });
  });

  test('02 - Listar tipos sin registros', async () => {

    servicios.listarTipos.mockResolvedValue([]);

    await controlador.listarTipos(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: []
    });
  });

  test('03 - Listar solicitudes con paginacion predeterminada', async () => {

    const resultado = {
      datos: [registro],
      total: 1
    };

    servicios.listarPqrs.mockResolvedValue(resultado);

    await controlador.listarPqrs(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(servicios.listarPqrs).toHaveBeenCalledWith({
      estado: undefined,
      tipo: undefined,
      page: 1,
      limit: 20
    });

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      ...resultado
    });
  });

  test('04 - Aplicar filtros y paginacion', async () => {

    req.query = {
      estado: 'PENDIENTE',
      tipo: '1',
      page: '2',
      limit: '10'
    };

    servicios.listarPqrs.mockResolvedValue({
      datos: [],
      total: 0
    });

    await controlador.listarPqrs(req, res);

    expect(servicios.listarPqrs)
      .toHaveBeenCalledWith(req.query);
  });

  test('05 - Consultar solicitud existente', async () => {

    await controlador.obtenerPqrs(req, res);

    expect(servicios.obtenerPqrsPorId)
      .toHaveBeenCalledWith(1);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: registro
    });
  });

  test.each([
    'obtenerPqrs',
    'actualizarPqrs',
    'cambiarEstado'
  ])('06 - Solicitud inexistente HTTP 404: %s',
    async nombre => {

    servicios.obtenerPqrsPorId.mockResolvedValue(null);

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'PQRS no encontrada'
    });
  });

  test.each([
    'crearPqrs',
    'actualizarPqrs',
    'cambiarEstado'
  ])('07 - Rechazar datos invalidos: %s',
    async nombre => {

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
  });

  test('08 - Crear solicitud y normalizar datos', async () => {

    await controlador.crearPqrs(req, res);

    expect(res.status).toHaveBeenCalledWith(201);

    expect(servicios.crearPqrs).toHaveBeenCalledWith({
      id_TipoPQRSF: 1,
      nombre_cliente: 'Claus',
      apellido_cliente: 'Gonzalez',
      email_cliente: 'cliente@example.com',
      telefono_cliente: '3000000000',
      asunto: 'Solicitud de prueba',
      mensaje: 'Mensaje de prueba'
    });

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'PQRS registrada exitosamente',
      datos: registro
    });
  });

  test.each([undefined, '', '   '])(
    '09 - Crear solicitud sin telefono: %s',
    async telefono => {

    req.body.telefono_cliente = telefono;

    await controlador.crearPqrs(req, res);

    expect(servicios.crearPqrs).toHaveBeenCalledWith(
      expect.objectContaining({
        telefono_cliente: null
      })
    );
  });

  test('10 - Actualizar solicitud pendiente', async () => {

    await controlador.actualizarPqrs(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(servicios.actualizarPqrs).toHaveBeenCalledWith(
      1,
      {
        id_TipoPQRSF: 1,
        nombre_cliente: 'Claus',
        apellido_cliente: 'Gonzalez',
        email_cliente: 'cliente@example.com',
        telefono_cliente: '3000000000',
        asunto: 'Solicitud de prueba',
        mensaje: 'Mensaje de prueba'
      }
    );

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'PQRS actualizada',
      datos: registro
    });
  });

  test.each([undefined, '', '   '])(
    '11 - Actualizar solicitud sin telefono: %s',
    async telefono => {

    req.body.telefono_cliente = telefono;

    await controlador.actualizarPqrs(req, res);

    expect(servicios.actualizarPqrs).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        telefono_cliente: null
      })
    );
  });

  test('12 - Impedir editar solicitud no pendiente', async () => {

    servicios.actualizarPqrs.mockResolvedValue(null);

    await controlador.actualizarPqrs(req, res);

    expect(res.status).toHaveBeenCalledWith(409);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Solo se pueden editar PQRS en estado PENDIENTE'
    });
  });

  test.each([
    'PENDIENTE',
    'EN_PROCESO',
    'RESUELTO',
    'CERRADO'
  ])('13 - Cambiar estado de solicitud: %s',
    async estado => {

    req.body.estado = estado;

    const actualizado = { id: 1, estado };

    servicios.cambiarEstadoPqrs
      .mockResolvedValue(actualizado);

    await controlador.cambiarEstado(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(servicios.cambiarEstadoPqrs)
      .toHaveBeenCalledWith(1, {
        estado,
        respuesta: 'Solicitud atendida',
        atendido_por: 4
      });

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Estado actualizado',
      datos: actualizado
    });
  });

  test.each([undefined, '', '   '])(
    '14 - Cambiar estado sin respuesta: %s',
    async respuesta => {

    req.body.respuesta = respuesta;

    await controlador.cambiarEstado(req, res);

    expect(servicios.cambiarEstadoPqrs)
      .toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          respuesta: null
        })
      );
  });

  test('15 - Cambiar estado sin usuario asociado', async () => {

    delete req.usuario;

    await controlador.cambiarEstado(req, res);

    expect(servicios.cambiarEstadoPqrs)
      .toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          atendido_por: null
        })
      );
  });

  test('16 - Eliminar solicitud existente', async () => {

    await controlador.eliminarPqrs(req, res);

    expect(servicios.eliminarPqrs)
      .toHaveBeenCalledWith(1);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'PQRS eliminada',
      datos: registro
    });
  });

  test('17 - Eliminar solicitud inexistente', async () => {

    servicios.eliminarPqrs.mockResolvedValue(false);

    await controlador.eliminarPqrs(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test.each([
    ['listarTipos', 'listarTipos', 500],
    ['listarPqrs', 'listarPqrs', 500],
    ['obtenerPqrs', 'obtenerPqrsPorId', 500],
    ['crearPqrs', 'crearPqrs', 500],
    ['actualizarPqrs', 'actualizarPqrs', 500],
    ['cambiarEstado', 'cambiarEstadoPqrs', 400],
    ['eliminarPqrs', 'eliminarPqrs', 500]
  ])('18 - Manejar error del servicio: %s',
    async (nombre, servicio, codigo) => {

    servicios[servicio].mockRejectedValue(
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

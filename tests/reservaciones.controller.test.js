import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const servicios = {
  listarReservaciones: jest.fn(),
  obtenerReservacionPorId: jest.fn(),
  listarMesasDisponibles: jest.fn(),
  crearReservacion: jest.fn(),
  actualizarReservacion: jest.fn(),
  cambiarEstadoReservacion: jest.fn()
};

const validationResult = jest.fn();

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/reservaciones.service.js',
  () => servicios
);

const controlador = await import(
  '../controllers/reservaciones.controller.js'
);

let req;
let res;

const reserva = {
  id: 1,
  mesa_id: 2,
  estado: 'PENDIENTE'
};

beforeEach(() => {
  jest.resetAllMocks();

  req = {
    params: { id: '1' },
    query: {
      fecha: '2026-12-10',
      hora: '18:00'
    },
    body: {
      mesa_id: 2,
      nombre_cliente: 'Cliente de prueba',
      cantidad_personas: 4,
      fecha: '2026-12-10',
      hora: '18:00',
      estado: 'CONFIRMADA'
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

  servicios.listarReservaciones.mockResolvedValue([reserva]);
  servicios.obtenerReservacionPorId.mockResolvedValue(reserva);
  servicios.listarMesasDisponibles.mockResolvedValue([{ id: 2 }]);
  servicios.crearReservacion.mockResolvedValue(reserva);
  servicios.actualizarReservacion.mockResolvedValue(reserva);
  servicios.cambiarEstadoReservacion.mockResolvedValue(reserva);
});

describe('MANGATA - Controlador de reservaciones', () => {

  test('01 - Listar reservaciones correctamente', async () => {

    await controlador.listarReservaciones(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: [reserva]
    });
  });

  test('02 - Listar reservaciones sin registros', async () => {

    servicios.listarReservaciones.mockResolvedValue([]);

    await controlador.listarReservaciones(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: []
    });
  });

  test('03 - Consultar reservacion existente', async () => {

    await controlador.obtenerReservacion(req, res);

    expect(servicios.obtenerReservacionPorId)
      .toHaveBeenCalledWith(1);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: reserva
    });
  });

  test('04 - Consultar mesas disponibles', async () => {

    await controlador.listarMesasDisponibles(req, res);

    expect(servicios.listarMesasDisponibles)
      .toHaveBeenCalledWith(req.query);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: [{ id: 2 }]
    });
  });

  test('05 - Consultar horario sin mesas disponibles', async () => {

    servicios.listarMesasDisponibles.mockResolvedValue([]);

    await controlador.listarMesasDisponibles(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: []
    });
  });

  test('06 - Crear reservacion correctamente', async () => {

    await controlador.crearReservacion(req, res);

    expect(servicios.crearReservacion)
      .toHaveBeenCalledWith(req.body);

    expect(res.status).toHaveBeenCalledWith(201);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Reservacion creada correctamente',
      datos: reserva
    });
  });

  test('07 - Actualizar reservacion correctamente', async () => {

    await controlador.actualizarReservacion(req, res);

    expect(servicios.actualizarReservacion)
      .toHaveBeenCalledWith(1, req.body);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Reservacion actualizada correctamente',
      datos: reserva
    });
  });

  test.each([
    'PENDIENTE',
    'CONFIRMADA',
    'CANCELADA',
    'ATENDIDA'
  ])('08 - Cambiar estado de reservacion: %s',
    async estado => {

    req.body.estado = estado;

    const actualizado = { ...reserva, estado };

    servicios.cambiarEstadoReservacion
      .mockResolvedValue(actualizado);

    await controlador.cambiarEstadoReservacion(req, res);

    expect(servicios.cambiarEstadoReservacion)
      .toHaveBeenCalledWith(1, estado);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Estado de reservacion actualizado',
      datos: actualizado
    });
  });

  test.each([
    ['crearReservacion', 'crearReservacion'],
    ['actualizarReservacion', 'actualizarReservacion'],
    ['cambiarEstadoReservacion', 'cambiarEstadoReservacion']
  ])('09 - Rechazar datos invalidos: %s',
    async (nombre, servicio) => {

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

    expect(servicios[servicio]).not.toHaveBeenCalled();
  });

  test.each([
    ['obtenerReservacion', 'obtenerReservacionPorId'],
    ['actualizarReservacion', 'actualizarReservacion'],
    ['cambiarEstadoReservacion', 'cambiarEstadoReservacion']
  ])('10 - Rechazar identificador invalido: %s',
    async (nombre, servicio) => {

    req.params.id = 'invalido';

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'ID de reservacion invalido'
    });

    expect(servicios[servicio]).not.toHaveBeenCalled();
  });

  test.each([
    ['obtenerReservacion', 'obtenerReservacionPorId'],
    ['actualizarReservacion', 'actualizarReservacion'],
    ['cambiarEstadoReservacion', 'cambiarEstadoReservacion']
  ])('11 - Reservacion inexistente HTTP 404: %s',
    async (nombre, servicio) => {

    servicios[servicio].mockResolvedValue(null);

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Reservacion no encontrada'
    });
  });

  test.each([
    ['listarReservaciones', 'listarReservaciones', 500],
    ['obtenerReservacion', 'obtenerReservacionPorId', 500],
    ['listarMesasDisponibles', 'listarMesasDisponibles', 400],
    ['crearReservacion', 'crearReservacion', 400],
    ['actualizarReservacion', 'actualizarReservacion', 400],
    ['cambiarEstadoReservacion', 'cambiarEstadoReservacion', 400]
  ])('12 - Manejar error del servicio: %s',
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

import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const {
  listarReservaciones,
  obtenerReservacionPorId,
  listarMesasDisponibles,
  crearReservacion,
  actualizarReservacion,
  cambiarEstadoReservacion
} = await import('../services/reservaciones.service.js');

const datos = {
  mesa_id: 1,
  nombre_cliente: 'Cliente Prueba',
  email_cliente: 'cliente@example.com',
  telefono_cliente: '3000000000',
  fecha: '2026-12-20',
  hora: '13:00',
  personas: 4,
  observaciones: 'Prueba automatizada'
};

const reserva = {
  id: 1,
  ...datos,
  estado: 'PENDIENTE'
};

const mesa = {
  id: 1,
  numero: 1,
  estado: 'LIBRE',
  activa: 1
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('MANGATA - Gestion de reservaciones', () => {

  test('01 - Listar reservaciones', async () => {
    query.mockResolvedValueOnce([[reserva]]);
    expect(await listarReservaciones()).toEqual([reserva]);
  });

  test('02 - Listar reservaciones sin registros', async () => {
    query.mockResolvedValueOnce([[]]);
    expect(await listarReservaciones()).toEqual([]);
  });

  test('03 - Consultar reservacion existente', async () => {
    query.mockResolvedValueOnce([[reserva]]);
    expect(await obtenerReservacionPorId(1)).toEqual(reserva);
  });

  test('04 - Consultar reservacion inexistente', async () => {
    query.mockResolvedValueOnce([[]]);
    expect(await obtenerReservacionPorId(999)).toBeNull();
  });

  test('05 - Consultar mesas disponibles', async () => {
    query.mockResolvedValueOnce([[mesa]]);

    expect(await listarMesasDisponibles({
      fecha: datos.fecha,
      hora: datos.hora
    })).toEqual([mesa]);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('NOT EXISTS'),
      [datos.fecha, datos.hora, datos.hora]
    );
  });

  test('06 - Consultar horario sin mesas disponibles', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarMesasDisponibles({
      fecha: datos.fecha,
      hora: datos.hora
    })).toEqual([]);
  });

  test('07 - Rechazar fecha vacia', async () => {
    await expect(listarMesasDisponibles({
      fecha: '',
      hora: datos.hora
    })).rejects.toThrow('La fecha y la hora son obligatorias');
  });

  test('08 - Rechazar hora vacia', async () => {
    await expect(listarMesasDisponibles({
      fecha: datos.fecha,
      hora: ''
    })).rejects.toThrow('La fecha y la hora son obligatorias');
  });

  test('09 - Rechazar fecha invalida', async () => {
    await expect(listarMesasDisponibles({
      fecha: 'INVALIDA',
      hora: datos.hora
    })).rejects.toThrow('La fecha o la hora no son validas');
  });

  test('10 - Crear reservacion correctamente', async () => {
    query
      .mockResolvedValueOnce([[mesa]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([[reserva]]);

    expect(await crearReservacion(datos)).toEqual(reserva);

    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('INSERT INTO reservaciones'),
      [
        1,
        datos.nombre_cliente,
        datos.email_cliente,
        datos.telefono_cliente,
        datos.fecha,
        datos.hora,
        4,
        datos.observaciones
      ]
    );
  });

  test('11 - Crear reservacion sin datos opcionales', async () => {
    query
      .mockResolvedValueOnce([[mesa]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([[reserva]]);

    await crearReservacion({
      ...datos,
      email_cliente: '',
      telefono_cliente: '',
      observaciones: ''
    });

    expect(query.mock.calls[2][1]).toEqual([
      1,
      datos.nombre_cliente,
      null,
      null,
      datos.fecha,
      datos.hora,
      4,
      null
    ]);
  });

  test('12 - Rechazar reservacion sin mesa', async () => {
    await expect(crearReservacion({
      ...datos,
      mesa_id: 0
    })).rejects.toThrow('La mesa es obligatoria');
  });

  test('13 - Rechazar identificador de mesa negativo', async () => {
    await expect(crearReservacion({
      ...datos,
      mesa_id: -1
    })).rejects.toThrow('La mesa es obligatoria');
  });

  test('14 - Rechazar nombre vacio', async () => {
    await expect(crearReservacion({
      ...datos,
      nombre_cliente: '   '
    })).rejects.toThrow('El nombre del cliente es obligatorio');
  });

  test('15 - Rechazar reservacion sin personas', async () => {
    await expect(crearReservacion({
      ...datos,
      personas: 0
    })).rejects.toThrow('El numero de personas debe ser mayor que cero');
  });

  test('16 - Rechazar cantidad negativa de personas', async () => {
    await expect(crearReservacion({
      ...datos,
      personas: -2
    })).rejects.toThrow('El numero de personas debe ser mayor que cero');
  });

  test('17 - Rechazar mesa inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    await expect(crearReservacion(datos))
      .rejects.toThrow('La mesa no existe');
  });

  test('18 - Rechazar mesa desactivada', async () => {
    query.mockResolvedValueOnce([[{
      ...mesa,
      activa: 0
    }]]);

    await expect(crearReservacion(datos))
      .rejects.toThrow('La mesa no esta activa');
  });

  test('19 - Rechazar mesa con estado inactivo', async () => {
    query.mockResolvedValueOnce([[{
      ...mesa,
      estado: 'INACTIVA'
    }]]);

    await expect(crearReservacion(datos))
      .rejects.toThrow('La mesa no esta activa');
  });

  test('20 - Impedir reservaciones en horarios ocupados', async () => {
    query
      .mockResolvedValueOnce([[mesa]])
      .mockResolvedValueOnce([[{ id: 2 }]]);

    await expect(crearReservacion(datos))
      .rejects.toThrow('La mesa ya tiene una reservacion en ese horario');

    expect(query).toHaveBeenCalledTimes(2);
  });

  test('21 - Actualizar reservacion correctamente', async () => {
    query
      .mockResolvedValueOnce([[reserva]])
      .mockResolvedValueOnce([[mesa]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[reserva]]);

    expect(await actualizarReservacion(1, datos))
      .toEqual(reserva);

    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('AND id <> ?'),
      [1, datos.fecha, datos.hora, datos.hora, 1]
    );
  });

  test('22 - Actualizar reservacion inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await actualizarReservacion(999, datos))
      .toBeNull();
  });

  test('23 - Impedir modificar reservacion cancelada', async () => {
    query.mockResolvedValueOnce([[{
      ...reserva,
      estado: 'CANCELADA'
    }]]);

    await expect(actualizarReservacion(1, datos))
      .rejects.toThrow('No se puede modificar una reservacion cancelada');
  });

  test('24 - Rechazar actualizacion sin mesa', async () => {
    query.mockResolvedValueOnce([[reserva]]);

    await expect(actualizarReservacion(1, {
      ...datos,
      mesa_id: 0
    })).rejects.toThrow('La mesa es obligatoria');
  });

  test('25 - Rechazar actualizacion con mesa negativa', async () => {
    query.mockResolvedValueOnce([[reserva]]);

    await expect(actualizarReservacion(1, {
      ...datos,
      mesa_id: -1
    })).rejects.toThrow('La mesa es obligatoria');
  });

  test('26 - Rechazar actualizacion sin nombre', async () => {
    query.mockResolvedValueOnce([[reserva]]);

    await expect(actualizarReservacion(1, {
      ...datos,
      nombre_cliente: ''
    })).rejects.toThrow('El nombre del cliente es obligatorio');
  });

  test('27 - Rechazar actualizacion sin personas', async () => {
    query.mockResolvedValueOnce([[reserva]]);

    await expect(actualizarReservacion(1, {
      ...datos,
      personas: 0
    })).rejects.toThrow('El numero de personas debe ser mayor que cero');
  });

  test('28 - Rechazar actualizacion con personas negativas', async () => {
    query.mockResolvedValueOnce([[reserva]]);

    await expect(actualizarReservacion(1, {
      ...datos,
      personas: -1
    })).rejects.toThrow('El numero de personas debe ser mayor que cero');
  });

  test('29 - Actualizar sin datos opcionales', async () => {
    query
      .mockResolvedValueOnce([[reserva]])
      .mockResolvedValueOnce([[mesa]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[reserva]]);

    await actualizarReservacion(1, {
      ...datos,
      email_cliente: '',
      telefono_cliente: '',
      observaciones: ''
    });

    expect(query.mock.calls[3][1]).toEqual([
      1,
      datos.nombre_cliente,
      null,
      null,
      datos.fecha,
      datos.hora,
      4,
      null,
      1
    ]);
  });

  test.each([
    'PENDIENTE',
    'CONFIRMADA',
    'CANCELADA',
    'ATENDIDA'
  ])('30 - Permitir estado valido %s', async (estado) => {
    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{
        ...reserva,
        estado
      }]]);

    const resultado = await cambiarEstadoReservacion(1, estado);

    expect(resultado.estado).toBe(estado);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('SET estado = ?'),
      [estado, 1]
    );
  });

  test('31 - Rechazar estado invalido', async () => {
    await expect(cambiarEstadoReservacion(1, 'INVALIDO'))
      .rejects.toThrow('Estado de reservacion invalido');

    expect(query).not.toHaveBeenCalled();
  });

  test('32 - Cambiar estado de reservacion inexistente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await cambiarEstadoReservacion(999, 'CONFIRMADA'))
      .toBeNull();
  });

  test('33 - Manejar error de base de datos', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(listarReservaciones())
      .rejects.toThrow('Error SQL');
  });

});

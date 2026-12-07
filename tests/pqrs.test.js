import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const {
  listarTipos,
  listarPqrs,
  obtenerPqrsPorId,
  crearPqrs,
  actualizarPqrs,
  cambiarEstadoPqrs,
  eliminarPqrs
} = await import('../services/pqrs.service.js');

const datos = {
  id_TipoPQRSF: 1,
  nombre_cliente: 'Cliente',
  apellido_cliente: 'Prueba',
  email_cliente: 'cliente@example.com',
  telefono_cliente: '3000000000',
  asunto: 'Prueba MANGATA',
  mensaje: 'Solicitud de prueba automatizada'
};

const registro = {
  id: 1,
  ...datos,
  estado: 'PENDIENTE'
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('MANGATA - Gestion de PQRSF', () => {

  test('01 - Listar tipos de PQRSF', async () => {
    const tipos = [{ id: 1, nombre: 'PETICION' }];

    query.mockResolvedValueOnce([tipos]);

    expect(await listarTipos()).toEqual(tipos);
  });

  test('02 - Listar tipos sin registros', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await listarTipos()).toEqual([]);
  });

  test('03 - Listar solicitudes sin filtros', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[registro]]);

    expect(await listarPqrs()).toEqual({
      datos: [registro],
      total: 1,
      page: 1,
      limit: 20
    });
  });

  test('04 - Filtrar solicitudes por estado', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[registro]]);

    await listarPqrs({ estado: 'PENDIENTE' });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('r.estado = ?'),
      ['PENDIENTE']
    );
  });

  test('05 - Filtrar solicitudes por tipo', async () => {
    query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([[]]);

    await listarPqrs({ tipo: 'queja' });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('t.TipoPQRSF = ?'),
      ['QUEJA']
    );
  });

  test('06 - Aplicar filtros y paginacion', async () => {
    query
      .mockResolvedValueOnce([[{ total: 15 }]])
      .mockResolvedValueOnce([[registro]]);

    const resultado = await listarPqrs({
      estado: 'PENDIENTE',
      tipo: 'peticion',
      page: 2,
      limit: 5
    });

    expect(resultado.page).toBe(2);
    expect(resultado.limit).toBe(5);
    expect(resultado.total).toBe(15);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('LIMIT ? OFFSET ?'),
      ['PENDIENTE', 'PETICION', 5, 5]
    );
  });

  test('07 - Listar solicitudes inexistentes', async () => {
    query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([[]]);

    const resultado = await listarPqrs();

    expect(resultado.datos).toEqual([]);
    expect(resultado.total).toBe(0);
  });

  test('08 - Consultar solicitud existente', async () => {
    query.mockResolvedValueOnce([[registro]]);

    expect(await obtenerPqrsPorId(1))
      .toEqual(registro);
  });

  test('09 - Consultar solicitud inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerPqrsPorId(999)).toBeNull();
  });

  test('10 - Crear solicitud correctamente', async () => {
    query
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([[registro]]);

    expect(await crearPqrs(datos)).toEqual(registro);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("'PENDIENTE'"),
      [
        1,
        datos.nombre_cliente,
        datos.apellido_cliente,
        datos.email_cliente,
        datos.telefono_cliente,
        datos.asunto,
        datos.mensaje
      ]
    );
  });

  test('11 - Crear solicitud sin telefono', async () => {
    query
      .mockResolvedValueOnce([{ insertId: 1 }])
      .mockResolvedValueOnce([[registro]]);

    await crearPqrs({
      ...datos,
      telefono_cliente: ''
    });

    expect(query.mock.calls[0][1][4]).toBeNull();
  });

  test('12 - Actualizar solicitud pendiente', async () => {
    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[registro]]);

    expect(await actualizarPqrs(1, datos))
      .toEqual(registro);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("estado = 'PENDIENTE'"),
      expect.any(Array)
    );
  });

  test('13 - Actualizar solicitud sin telefono', async () => {
    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[registro]]);

    await actualizarPqrs(1, {
      ...datos,
      telefono_cliente: ''
    });

    expect(query.mock.calls[0][1][4]).toBeNull();
  });

  test('14 - Rechazar actualizacion no disponible', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await actualizarPqrs(999, datos))
      .toBeNull();
  });

  test.each([
    'PENDIENTE',
    'EN_PROCESO',
    'RESUELTO',
    'CERRADO'
  ])('15 - Permitir estado valido %s', async (estado) => {
    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[{
        ...registro,
        estado
      }]]);

    const resultado = await cambiarEstadoPqrs(1, {
      estado,
      respuesta: 'Solicitud atendida',
      atendido_por: 1
    });

    expect(resultado.estado).toBe(estado);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('SET estado = ?'),
      [estado, 'Solicitud atendida', 1, 1]
    );
  });

  test('16 - Rechazar estado invalido', async () => {
    await expect(cambiarEstadoPqrs(1, {
      estado: 'INVALIDO'
    })).rejects.toThrow('Estado invalido');

    expect(query).not.toHaveBeenCalled();
  });

  test('17 - Cambiar estado sin respuesta', async () => {
    query
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[registro]]);

    await cambiarEstadoPqrs(1, {
      estado: 'EN_PROCESO'
    });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('SET estado = ?'),
      ['EN_PROCESO', null, null, 1]
    );
  });

  test('18 - Cambiar estado de solicitud inexistente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await cambiarEstadoPqrs(999, {
      estado: 'RESUELTO'
    })).toBeNull();
  });

  test('19 - Eliminar solicitud existente', async () => {
    query
      .mockResolvedValueOnce([[registro]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await eliminarPqrs(1)).toEqual(registro);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('DELETE FROM RegistroPQRSF'),
      [1]
    );
  });

  test('20 - Eliminar solicitud inexistente', async () => {
    query.mockResolvedValueOnce([[]]);

    expect(await eliminarPqrs(999)).toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  test('21 - Manejar error de base de datos', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(listarTipos())
      .rejects.toThrow('Error SQL');
  });

});

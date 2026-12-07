import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const servicios = {
  upsertMenuDia: jest.fn(),
  obtenerMenuDiaPorFecha: jest.fn(),
  listarMenusDia: jest.fn(),
  limpiarMenusDia: jest.fn()
};

const validationResult = jest.fn();

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/menu-dia.service.js',
  () => servicios
);

const controlador = await import(
  '../controllers/menu-dia.controller.js'
);

let req;
let res;

const fecha = '2026-12-07';

beforeEach(() => {
  jest.resetAllMocks();

  req = {
    params: { fecha },
    query: {},
    body: {
      items: [{ platillo_id: '1' }]
    },
    usuario: { id: 1 }
  };

  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };

  validationResult.mockReturnValue({
    isEmpty: () => true,
    array: () => []
  });
});

describe('MANGATA - Controlador del menu del dia', () => {

  test.each([
    'upsertMenuDia',
    'obtenerMenuDiaPorFecha',
    'listarMenusDia',
    'limpiarMenusDia'
  ])('01 - Rechazar datos invalidos: %s', async (nombre) => {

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

  test('02 - Rechazar menu sin items', async () => {

    req.body.items = [];

    await controlador.upsertMenuDia(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(servicios.upsertMenuDia).not.toHaveBeenCalled();
  });

  test('03 - Rechazar menu sin propiedad items', async () => {

    delete req.body.items;

    await controlador.upsertMenuDia(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('04 - Crear menu correctamente', async () => {

    const menu = { id: 1, accion: 'created' };

    servicios.upsertMenuDia.mockResolvedValue(menu);

    await controlador.upsertMenuDia(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Menu del dia creado',
      accion: 'created',
      datos: menu
    });

    expect(servicios.upsertMenuDia).toHaveBeenCalledWith({
      fecha,
      publicado: 1,
      createdBy: 1,
      items: [{ platillo_id: 1, orden: 1 }]
    });
  });

  test('05 - Actualizar menu correctamente', async () => {

    const menu = { id: 1, accion: 'updated' };

    servicios.upsertMenuDia.mockResolvedValue(menu);

    await controlador.upsertMenuDia(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Menu del dia actualizado',
      accion: 'updated',
      datos: menu
    });
  });

  test.each([
    [undefined, 1],
    [true, 1],
    [false, 0],
    ['true', 1],
    ['false', 0],
    [' TRUE ', 1],
    [' FALSE ', 0],
    ['1', 1],
    ['0', 0],
    [1, 1],
    [0, 0]
  ])('06 - Normalizar publicado %s', async (valor, esperado) => {

    req.body.publicado = valor;

    servicios.upsertMenuDia.mockResolvedValue({
      accion: 'created'
    });

    await controlador.upsertMenuDia(req, res);

    expect(servicios.upsertMenuDia).toHaveBeenCalledWith(
      expect.objectContaining({
        publicado: esperado
      })
    );
  });

  test('07 - Convertir identificadores y orden', async () => {

    req.body.items = [
      { platillo_id: '10', orden: '3' },
      { platillo_id: '20' }
    ];

    servicios.upsertMenuDia.mockResolvedValue({
      accion: 'created'
    });

    await controlador.upsertMenuDia(req, res);

    expect(servicios.upsertMenuDia).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          { platillo_id: 10, orden: 3 },
          { platillo_id: 20, orden: 2 }
        ]
      })
    );
  });

  test('08 - Procesar solicitud sin usuario asociado', async () => {

    delete req.usuario;

    servicios.upsertMenuDia.mockResolvedValue({
      accion: 'created'
    });

    await controlador.upsertMenuDia(req, res);

    expect(servicios.upsertMenuDia).toHaveBeenCalledWith(
      expect.objectContaining({ createdBy: null })
    );
  });

  test('09 - Manejar error al crear menu', async () => {

    servicios.upsertMenuDia.mockRejectedValue(
      new Error('Error simulado')
    );

    await controlador.upsertMenuDia(req, res);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Error simulado'
    });
  });

  test('10 - Consultar menu publicado por fecha', async () => {

    const menu = { id: 1, fecha };

    servicios.obtenerMenuDiaPorFecha.mockResolvedValue(menu);

    await controlador.obtenerMenuDiaPorFecha(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: menu
    });

    expect(servicios.obtenerMenuDiaPorFecha)
      .toHaveBeenCalledWith(fecha, {
        soloPublicados: true
      });
  });

  test('11 - Consultar menu inexistente', async () => {

    servicios.obtenerMenuDiaPorFecha.mockResolvedValue(null);

    await controlador.obtenerMenuDiaPorFecha(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('12 - Consultar menu del dia actual', async () => {

    const menu = { id: 1 };

    servicios.obtenerMenuDiaPorFecha.mockResolvedValue(menu);

    await controlador.obtenerMenuDiaHoy(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: menu
    });

    expect(servicios.obtenerMenuDiaPorFecha)
      .toHaveBeenCalledWith(
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        { soloPublicados: true }
      );
  });

  test('13 - Consultar dia sin menu publicado', async () => {

    servicios.obtenerMenuDiaPorFecha.mockResolvedValue(null);

    await controlador.obtenerMenuDiaHoy(req, res);

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'No hay menu del dia publicado para hoy'
    });
  });

  test('14 - Listar menus publicados', async () => {

    const menus = [{ id: 1, fecha }];

    req.query = {
      desde: '2026-12-01',
      hasta: fecha
    };

    servicios.listarMenusDia.mockResolvedValue(menus);

    await controlador.listarMenusDia(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: menus
    });

    expect(servicios.listarMenusDia).toHaveBeenCalledWith({
      desde: '2026-12-01',
      hasta: fecha,
      soloPublicados: true
    });
  });

  test('15 - Listar menus sin registros', async () => {

    servicios.listarMenusDia.mockResolvedValue([]);

    await controlador.listarMenusDia(req, res);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: []
    });
  });

  test('16 - Limpiar menus por rango de fechas', async () => {

    req.query = {
      desde: '2026-12-01',
      hasta: fecha
    };

    const resultado = { eliminados: 3 };

    servicios.limpiarMenusDia.mockResolvedValue(resultado);

    await controlador.limpiarMenusDia(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: expect.stringContaining('Se eliminaron 3'),
      datos: resultado
    });

    expect(servicios.limpiarMenusDia).toHaveBeenCalledWith({
      desde: '2026-12-01',
      hasta: fecha
    });
  });

  test.each([
    ['obtenerMenuDiaPorFecha', 'obtenerMenuDiaPorFecha'],
    ['obtenerMenuDiaHoy', 'obtenerMenuDiaPorFecha'],
    ['listarMenusDia', 'listarMenusDia'],
    ['limpiarMenusDia', 'limpiarMenusDia']
  ])('17 - Manejar error HTTP 500: %s',
    async (nombre, servicio) => {

    servicios[servicio].mockRejectedValue(
      new Error('Error simulado')
    );

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(500);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Error simulado'
    });
  });

});

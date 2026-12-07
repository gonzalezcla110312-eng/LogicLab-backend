import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const mesas = {
  listarMesas: jest.fn(),
  crearMesa: jest.fn(),
  actualizarMesa: jest.fn(),
  liberarMesa: jest.fn()
};

const pedidos = {
  crearPedidoConDetalle: jest.fn(),
  listarPedidos: jest.fn(),
  listarPedidosActivosCocina: jest.fn(),
  listarPedidosListosParaRecoger: jest.fn(),
  obtenerPedidoActivoPorMesa: jest.fn(),
  obtenerPedidoPorId: jest.fn(),
  cambiarEstadoPedidoYLiberarMesa: jest.fn(),
  actualizarPedidoActivo: jest.fn(),
  marcarPedidoEntregadoPorCocina: jest.fn()
};

const validationResult = jest.fn();

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule(
  '../services/mesas.service.js',
  () => mesas
);

jest.unstable_mockModule(
  '../services/pedidos.service.js',
  () => pedidos
);

const controlador = await import(
  '../controllers/mesas.controller.js'
);

let req;
let res;

beforeEach(() => {
  jest.resetAllMocks();

  req = {
    params: {
      id: '1',
      pedidoId: '13'
    },
    body: {
      numero: 1,
      usuario_id: '4',
      estado: 'PENDIENTE',
      items: [
        { platillo_id: 27, cantidad: 1 },
        { platillo_id: 26, cantidad: 1 }
      ]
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
});

const casos = [
  ['listarMesas', mesas.listarMesas, 200, 500],
  ['crearMesa', mesas.crearMesa, 201, 400],
  ['actualizarMesa', mesas.actualizarMesa, 200, 400],
  ['liberarMesa', mesas.liberarMesa, 200, 400],
  ['crearPedido', pedidos.crearPedidoConDetalle, 201, 400],
  ['listarPedidos', pedidos.listarPedidos, 200, 500],
  ['listarPedidosActivosCocina', pedidos.listarPedidosActivosCocina, 200, 500],
  ['listarPedidosListosParaRecoger', pedidos.listarPedidosListosParaRecoger, 200, 500],
  ['obtenerPedidoActivoMesa', pedidos.obtenerPedidoActivoPorMesa, 200, 500],
  ['obtenerPedidoPorId', pedidos.obtenerPedidoPorId, 200, 500],
  ['actualizarEstadoPedido', pedidos.cambiarEstadoPedidoYLiberarMesa, 200, 400],
  ['actualizarPedidoActivo', pedidos.actualizarPedidoActivo, 200, 400],
  ['marcarPedidoEntregadoCocina', pedidos.marcarPedidoEntregadoPorCocina, 200, 400]
];

describe('MANGATA - Controlador de mesas y pedidos', () => {

  test.each(casos)(
    '01 - Respuesta exitosa: %s',
    async (nombre, servicio, codigo) => {

      const datos = {
        id: 13,
        estado: 'PARA_ENTREGA',
        total: 20000
      };

      servicio.mockResolvedValue(datos);

      await controlador[nombre](req, res);

      expect(res.status).toHaveBeenCalledWith(codigo);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          exito: true,
          datos
        })
      );

      expect(servicio).toHaveBeenCalledTimes(1);
    }
  );

  test.each(casos)(
    '02 - Manejar error del servicio: %s',
    async (nombre, servicio, codigo, codigoError) => {

      servicio.mockRejectedValue(
        new Error('Error simulado')
      );

      await controlador[nombre](req, res);

      expect(res.status).toHaveBeenCalledWith(codigoError);

      expect(res.json).toHaveBeenCalledWith({
        exito: false,
        error: 'Error simulado'
      });
    }
  );

  test.each([
    ['crearMesa', mesas.crearMesa],
    ['actualizarMesa', mesas.actualizarMesa],
    ['crearPedido', pedidos.crearPedidoConDetalle],
    ['actualizarEstadoPedido', pedidos.cambiarEstadoPedidoYLiberarMesa],
    ['actualizarPedidoActivo', pedidos.actualizarPedidoActivo],
    ['marcarPedidoEntregadoCocina', pedidos.marcarPedidoEntregadoPorCocina]
  ])('03 - Rechazar datos invalidos: %s',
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

    expect(servicio).not.toHaveBeenCalled();
  });

  test.each([
    ['actualizarMesa', mesas.actualizarMesa],
    ['liberarMesa', mesas.liberarMesa],
    ['obtenerPedidoActivoMesa', pedidos.obtenerPedidoActivoPorMesa],
    ['obtenerPedidoPorId', pedidos.obtenerPedidoPorId],
    ['actualizarEstadoPedido', pedidos.cambiarEstadoPedidoYLiberarMesa],
    ['actualizarPedidoActivo', pedidos.actualizarPedidoActivo],
    ['marcarPedidoEntregadoCocina', pedidos.marcarPedidoEntregadoPorCocina]
  ])('04 - Recurso inexistente HTTP 404: %s',
    async (nombre, servicio) => {

    servicio.mockResolvedValue(null);

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ exito: false })
    );
  });

  test.each([
    ['liberarMesa', 'id', mesas.liberarMesa],
    ['obtenerPedidoActivoMesa', 'id', pedidos.obtenerPedidoActivoPorMesa],
    ['obtenerPedidoPorId', 'pedidoId', pedidos.obtenerPedidoPorId]
  ])('05 - Rechazar identificador invalido: %s',
    async (nombre, parametro, servicio) => {

    req.params[parametro] = 'invalido';

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(servicio).not.toHaveBeenCalled();
  });

  test('06 - Registrar mesa correctamente', async () => {

    mesas.crearMesa.mockResolvedValue({ id: 1 });

    await controlador.crearMesa(req, res);

    expect(mesas.crearMesa).toHaveBeenCalledWith(req.body);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Mesa registrada',
      datos: { id: 1 }
    });
  });

  test('07 - Actualizar mesa con identificador numerico', async () => {

    mesas.actualizarMesa.mockResolvedValue({ id: 1 });

    await controlador.actualizarMesa(req, res);

    expect(mesas.actualizarMesa).toHaveBeenCalledWith(
      1,
      req.body
    );
  });

  test('08 - Liberar mesa manualmente', async () => {

    mesas.liberarMesa.mockResolvedValue({
      id: 1,
      estado: 'LIBRE'
    });

    await controlador.liberarMesa(req, res);

    expect(mesas.liberarMesa).toHaveBeenCalledWith(1);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        mensaje: 'Mesa liberada manualmente'
      })
    );
  });

  test('09 - Crear pedido con detalle', async () => {

    pedidos.crearPedidoConDetalle.mockResolvedValue({
      id: 13,
      total: 20000
    });

    await controlador.crearPedido(req, res);

    expect(pedidos.crearPedidoConDetalle)
      .toHaveBeenCalledWith({
        mesaId: 1,
        usuarioId: 4,
        items: req.body.items
      });

    expect(res.status).toHaveBeenCalledWith(201);
  });

  test.each([
    'PENDIENTE',
    'COCINANDO',
    'PARA_ENTREGA',
    'ENTREGADO'
  ])('10 - Actualizar estado del pedido: %s',
    async (estado) => {

    req.body.estado = estado;

    pedidos.cambiarEstadoPedidoYLiberarMesa
      .mockResolvedValue({ id: 13, estado });

    await controlador.actualizarEstadoPedido(req, res);

    expect(pedidos.cambiarEstadoPedidoYLiberarMesa)
      .toHaveBeenCalledWith(13, estado);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        mensaje: `Estado de pedido actualizado a ${estado}`
      })
    );
  });

  test.each([
    'PAGADO',
    'CANCELADO'
  ])('11 - Finalizar pedido y liberar mesa: %s',
    async (estado) => {

    req.body.estado = estado;

    pedidos.cambiarEstadoPedidoYLiberarMesa
      .mockResolvedValue({ id: 13, estado });

    await controlador.actualizarEstadoPedido(req, res);

    expect(pedidos.cambiarEstadoPedidoYLiberarMesa)
      .toHaveBeenCalledWith(13, estado);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        mensaje: `Pedido marcado como ${estado} y mesa liberada`
      })
    );
  });

  test('12 - Consultar pedido activo de una mesa', async () => {

    pedidos.obtenerPedidoActivoPorMesa
      .mockResolvedValue({ id: 13 });

    await controlador.obtenerPedidoActivoMesa(req, res);

    expect(pedidos.obtenerPedidoActivoPorMesa)
      .toHaveBeenCalledWith(1);
  });

  test('13 - Consultar pedido por identificador', async () => {

    pedidos.obtenerPedidoPorId
      .mockResolvedValue({ id: 13 });

    await controlador.obtenerPedidoPorId(req, res);

    expect(pedidos.obtenerPedidoPorId)
      .toHaveBeenCalledWith(13);
  });

  test('14 - Actualizar detalle de pedido activo', async () => {

    pedidos.actualizarPedidoActivo
      .mockResolvedValue({ id: 13 });

    await controlador.actualizarPedidoActivo(req, res);

    expect(pedidos.actualizarPedidoActivo)
      .toHaveBeenCalledWith(13, req.body.items);
  });

  test('15 - Actualizar pedido desde cocina', async () => {

    pedidos.marcarPedidoEntregadoPorCocina
      .mockResolvedValue({
        id: 13,
        estado: 'PARA_ENTREGA'
      });

    await controlador.marcarPedidoEntregadoCocina(req, res);

    expect(pedidos.marcarPedidoEntregadoPorCocina)
      .toHaveBeenCalledWith(13);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        mensaje: 'Pedido actualizado por cocina a estado PARA_ENTREGA'
      })
    );
  });

});

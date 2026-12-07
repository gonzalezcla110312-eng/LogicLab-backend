import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import {
  autenticacion,
  verificarRoles,
  verificarAdmin
} from '../middleware/autenticacion.js';

const secreto = 'mangata-secreto-exclusivo-pruebas';
const secretoAnterior = process.env.JWT_SECRET;

beforeAll(() => {
  process.env.JWT_SECRET = secreto;
});

afterAll(() => {
  if (secretoAnterior === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = secretoAnterior;
  }
});

const app = express();

app.get('/perfil', autenticacion, (req, res) => {
  res.json({ exito: true, usuario: req.usuario });
});

app.get('/admin', autenticacion, verificarAdmin, (req, res) => {
  res.json({ exito: true });
});

app.get('/cocina', autenticacion,
  verificarRoles('cocinero'), (req, res) => {
    res.json({ exito: true });
});

app.get('/mesero', autenticacion,
  verificarRoles('mesero'), (req, res) => {
    res.json({ exito: true });
});

app.get('/sin-autenticacion',
  verificarRoles('administrador'), (req, res) => {
    res.json({ exito: true });
});

const generarToken = (rol) => jwt.sign(
  { id: 1, rol },
  secreto,
  { expiresIn: '1h' }
);

describe('MANGATA - Autenticacion y seguridad', () => {

  test('01 - Rechazar solicitud sin token', async () => {
    const res = await request(app).get('/perfil');
    expect(res.status).toBe(401);
    expect(res.body.exito).toBe(false);
  });

  test('02 - Rechazar token invalido', async () => {
    const res = await request(app)
      .get('/perfil')
      .set('Authorization', 'Bearer token-invalido');

    expect(res.status).toBe(401);
  });

  test('03 - Aceptar token valido', async () => {
    const res = await request(app)
      .get('/perfil')
      .set('Authorization',
        `Bearer ${generarToken('mesero')}`);

    expect(res.status).toBe(200);
    expect(res.body.usuario.rol).toBe('mesero');
  });

  test('04 - Rechazar token expirado', async () => {
    const token = jwt.sign(
      { id: 1, rol: 'mesero' },
      secreto,
      { expiresIn: -60 }
    );

    const res = await request(app)
      .get('/perfil')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  test('05 - Rechazar token con firma incorrecta', async () => {
    const token = jwt.sign(
      { id: 1, rol: 'administrador' },
      'otro-secreto'
    );

    const res = await request(app)
      .get('/perfil')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  test('06 - Permitir acceso al administrador', async () => {
    const res = await request(app)
      .get('/admin')
      .set('Authorization',
        `Bearer ${generarToken('administrador')}`);

    expect(res.status).toBe(200);
  });

  test('07 - Impedir acceso administrativo al mesero', async () => {
    const res = await request(app)
      .get('/admin')
      .set('Authorization',
        `Bearer ${generarToken('mesero')}`);

    expect(res.status).toBe(403);
  });

  test('08 - Permitir acceso al cocinero', async () => {
    const res = await request(app)
      .get('/cocina')
      .set('Authorization',
        `Bearer ${generarToken('cocinero')}`);

    expect(res.status).toBe(200);
  });

  test('09 - Impedir acceso a cocina al mesero', async () => {
    const res = await request(app)
      .get('/cocina')
      .set('Authorization',
        `Bearer ${generarToken('mesero')}`);

    expect(res.status).toBe(403);
  });

  test('10 - Permitir acceso al mesero', async () => {
    const res = await request(app)
      .get('/mesero')
      .set('Authorization',
        `Bearer ${generarToken('mesero')}`);

    expect(res.status).toBe(200);
  });

  test('11 - Rechazar usuario no autenticado', async () => {
    const res = await request(app)
      .get('/sin-autenticacion');

    expect(res.status).toBe(401);
  });

  test('12 - Reconocer roles en mayusculas', async () => {
    const res = await request(app)
      .get('/admin')
      .set('Authorization',
        `Bearer ${generarToken('ADMINISTRADOR')}`);

    expect(res.status).toBe(200);
  });

});

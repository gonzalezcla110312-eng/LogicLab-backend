import express from 'express';
import { pipeline } from 'node:stream/promises';
import { obtenerImagenAzure } from './services/azure-storage.service.js';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import { dbReady } from './config/db.js';
import swaggerSpec from './config/swagger.js';

import rutasUsuarios from './routes/usuarios.routes.js';
import rutasMesas from './routes/mesas.routes.js';
import rutasPlatillos from './routes/platillos.routes.js';
import rutasMenuDia from './routes/menu-dia.routes.js';
import rutasDashboardAdmin from './routes/dashboard-admin.routes.js';
import rutasPqrs from './routes/pqrs.routes.js';
import rutasReservaciones from './routes/reservaciones.routes.js';

dotenv.config();

const app = express();

app.disable('x-powered-by');

const allowedOrigin = process.env.CORS_ORIGIN || '*';
app.use(cors({ origin: allowedOrigin }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.get('/uploads/platillos/:nombre', async (req, res, next) => {
  try {
    const imagen = await obtenerImagenAzure(req.params.nombre);

    if (!imagen) {
      return next();
    }

    res.setHeader(
      'Content-Type',
      imagen.contentType || 'application/octet-stream'
    );

    if (imagen.contentLength !== undefined) {
      res.setHeader('Content-Length', imagen.contentLength);
    }

    res.setHeader('Cache-Control', 'public, max-age=3600');

    await pipeline(imagen.readableStreamBody, res);
  } catch (error) {
    console.error('Error consultando Azure Blob Storage:', error.message);

    if (res.headersSent) {
      return res.destroy(error);
    }

    return res.status(502).json({
      exito: false,
      error: 'No se pudo recuperar la imagen'
    });
  }
});

app.use('/uploads', express.static('uploads'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api-docs.json', (_req, res) => {
  res.json(swaggerSpec);
});

app.get('/', (_req, res) => {
  res.json({
    mensaje: 'Bienvenido a la API REST del Restaurante',
    version: '3.0.0',
    estado: 'En linea'
  });
});

app.use('/api/usuarios', rutasUsuarios);
app.use('/api/mesas', rutasMesas);
app.use('/api/platillos', rutasPlatillos);
app.use('/api/menu-dia', rutasMenuDia);
app.use('/api/admin/dashboard', rutasDashboardAdmin);
app.use('/api/pqrs', rutasPqrs);
app.use('/api/reservaciones', rutasReservaciones);


app.use((req, res) => {
  res.status(404).json({
    exito: false,
    error: 'Ruta no encontrada',
    ruta: req.originalUrl
  });
});

const PUERTO = Number(process.env.PORT) || 3001;

const startServer = async () => {
  try {
    await dbReady;

    const iniciarEnPuerto = (puerto) => {
      const server = app.listen(puerto, () => {
        console.log(`
  =======================================
  SERVIDOR EJECUTANDOSE CORRECTAMENTE
  Puerto: ${puerto}
  URL: http://localhost:${puerto}
  =======================================
        `);
      });

      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE' && process.env.NODE_ENV !== 'production') {
          console.warn(`Puerto ${puerto} ocupado, reintentando en ${puerto + 1}...`);
          iniciarEnPuerto(puerto + 1);
          return;
        }

        throw error;
      });
    };

    iniciarEnPuerto(PUERTO);
  } catch (error) {
    console.error('No se pudo iniciar el servidor por error de base de datos:', error.message);
    process.exit(1);
  }
};

startServer();

export default app;

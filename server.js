const express = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());

// CONEXIÓN A LA BASE DE DATOS

mongoose.connect('mongodb://127.0.0.1:27017/practica20260820')
  .then(() => console.log('Conectado con éxito a MongoDB...'))
  .catch(err => console.error('Error al conectar a MongoDB:', err));

// MODELOS Y ESQUEMAS

// Esquema de la Bitácora
const BitacoraSchema = new mongoose.Schema({
  accion: { type: String, required: true },
  idDocumento: { type: mongoose.Schema.Types.ObjectId, required: true },
  nombreColeccion: { type: String, required: true },
  fechaHora: { type: Date, default: Date.now }
});
const Bitacora = mongoose.model('Bitacora', BitacoraSchema);

// Esquema del Producto
const ProductoSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  precio: { type: Number, required: true },
  enOferta: { type: Boolean, default: false },
  precioOferta: {
    type: Number,
    // Validación cruzada usando una función tradicional
    // para conservar el contexto de 'this'
    validate: {
      validator: function (valor) {
        // Si el producto está en oferta, el precio de oferta
        // es obligatorio y debe ser menor al precio regular
        if (this.enOferta) {
          return valor != null && valor < this.precio;
        }
        return true;
      },
      message: 'Oferta activa: requiere un precio menor al regular.'
    }
  }
});

// Hook de Mongoose (Middleware Post-Save)
ProductoSchema.post('save', async function (doc) {
  try {
    // Al guardarse el producto, creamos
    // automáticamente un registro en la bitácora
    await Bitacora.create({
      accion: 'CREAR',
      idDocumento: doc._id,
      nombreColeccion: 'Productos'
    });
    console.log(`[Bitácora] Registro de auditoría guardado automáticamente para el producto: ${doc._id}`);
  } catch (err) {
    console.error('Error crítico al escribir en la bitácora:', err);
  }
});

const Producto = mongoose.model('Producto', ProductoSchema);

// ENDPOINTS / RUTAS

// Endpoint único para guardar un producto
// Aquí se dispara la validación cruzada automáticamente y, si pasa, se ejecuta el hook.
app.post('/productos', async (req, res) => {
  try {
    const nuevoProducto = new Producto(req.body);
    // .save() ejecuta internamente la validación del esquema.
    // Si la validación falla, lanza un error y salta directamente al catch.
    // Si la validación pasa, guarda en la BD y luego dispara el hook post('save').
    await nuevoProducto.save();

    res.status(201).json({
      estado: 'éxito',
      mensaje: 'Producto validado y guardado correctamente. La acción se registró en la bitácora.',
      datos: nuevoProducto
    });
  } catch (error) {
    // Si el error es de validación de Mongoose, devolvemos un estado 400
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        estado: 'error_validacion',
        mensaje: error.message
      });
    }

    // Cualquier otro tipo de error del servidor
    res.status(500).json({ estado: 'error_servidor', mensaje: error.message });
  }
});

// Endpoint para mostrar todos los registros de la bitácora
app.get('/bitacora', async (req, res) => {
  try {
    const registros = await Bitacora.find().sort({ fechaHora: -1 });
    res.json(registros);
  } catch (error) {
    res.status(500).json({ estado: 'error', mensaje: error.message });
  }
});

// INICIO DEL SERVIDOR
const PUERTO = 3000;
app.listen(PUERTO, () => {
  console.log(`Servidor en ejecución en http://localhost:${PUERTO}`);
});
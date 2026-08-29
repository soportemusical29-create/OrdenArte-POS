# Soft Restaurant POS

Sistema de punto de venta (POS) para restaurante, desarrollado desde cero.

## Tecnología

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + Vite (web, escritorio Windows) |
| Backend | Python + FastAPI + SQLAlchemy |
| Base de datos | SQL Server Express (local) |

## Estructura

```
softrestaurant-pos/
├── backend/       # API REST (FastAPI)
│   └── app/
│       ├── main.py            # Punto de entrada
│       ├── config.py          # Configuración (env)
│       ├── database/session.py# Conexión SQL
│       ├── models/pos.py      # Modelos ORM
│       ├── schemas/pos.py     # Esquemas Pydantic
│       ├── crud/              # Lógica de acceso a datos
│       └── routers/           # Endpoints API
├── frontend/      # Interfaz web (React + Vite)
│   └── src/
│       ├── App.jsx
│       ├── pages/             # Páginas (Productos, Categorías, ...)
│       └── index.css
└── sql/           # (futuro) scripts SQL/manuales
```

## Requisitos

- Python 3.12
- Node.js 18+
- SQL Server Express (instancia local `localhost\SQLEXPRESS`)

## Configuración e instalación

### 1. Backend

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env   # editar la URL de conexión si es necesario
```

Las tablas se crean automáticamente al arrancar (BD: `SOFT_RESTAURANT_POS`).

### 2. Frontend

```bash
cd frontend
npm install
```

## Arranque

Opción A — scripts:
- `iniciar_backend.bat` → API en `http://127.0.0.1:8000`
- `iniciar_frontend.bat` → UI en `http://127.0.0.1:5173`

Opción B — manual:
```bash
# Terminal 1 (backend)
cd backend
.\.venv\Scripts\activate
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 (frontend)
cd frontend
npm run dev
```

## API disponibles

- `GET  /api/categorias`
- `POST /api/categorias`
- `GET  /api/productos`
- `POST /api/productos`
- `GET  /api/productos/{id}`
- `PUT  /api/productos/{id}`

Docs interactivas (Swagger): `http://127.0.0.1:8000/docs`

## Modelo de datos (tablas)

- `categorias`
- `productos`
- `formas_pago`
- `mesas`
- `usuarios`

## Próximos módulos (hoja de ruta)

- [x] Catálogo de productos y categorías
- [ ] Mapa de mesas
- [ ] Módulo de venta / POS
- [ ] Comandanero (impresión a cocina)
- [ ] Inventarios / almacén
- [ ] Administración y reportes
- [ ] Reservaciones
- [ ] Facturación CFDI (México)

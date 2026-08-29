export default function Inicio() {
  return (
    <div>
      <h1>Inicio</h1>
      <div className="card">
        <p><strong>Soft Restaurant POS</strong> — Sistema de punto de venta para restaurante.</p>
        <p>Backend: Python / FastAPI · Base de datos: SQL Server · Frontend: React</p>
      </div>
      <div className="grid-2-inv">
        <div className="card">
          <h3>Módulos disponibles</h3>
          <table>
            <tbody>
              <tr><td>Mapa de mesas</td><td>Apertura y estado de mesas</td></tr>
              <tr><td>Venta / POS</td><td>Cheques, ticket y cobro</td></tr>
              <tr><td>Comandanero</td><td>Comandas a cocina/bar</td></tr>
              <tr><td>Productos / Categorías</td><td>Catálogo del negocio</td></tr>
              <tr><td>Inventario</td><td>Insumos, almacenes y stock</td></tr>
              <tr><td>Reservaciones</td><td>Clientes y reservas de mesa</td></tr>
              <tr><td>Facturación</td><td>Emisión de facturas CFDI</td></tr>
              <tr><td>Reportes</td><td>Ventas y resúmenes</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>API</h3>
          <p className="mini">Docs interactivas de la API en <a href="http://127.0.0.1:8000/docs" target="_blank">/docs</a>.</p>
          <p className="mini">Backend: <code>127.0.0.1:8000</code> · Frontend: <code>127.0.0.1:5173</code></p>
        </div>
      </div>
    </div>
  )
}

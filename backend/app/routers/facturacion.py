from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.facturacion import Factura, FacturaDetalle
from app.models.mesas import Cheque, ChequeDetalle
from app.schemas.facturacion import FacturaCreate, FacturaOut

router = APIRouter(prefix="/api", tags=["facturacion"])


@router.post("/facturas", response_model=FacturaOut, status_code=status.HTTP_201_CREATED)
def crear_factura(data: FacturaCreate, db: Session = Depends(get_db)):
    cheque = db.query(Cheque).filter(Cheque.id == data.cheque_id).first()
    if cheque is None:
        raise HTTPException(status_code=404, detail="Cheque no encontrado")

    factura = Factura(
        cheque_id=cheque.id,
        rfc=data.rfc,
        razon_social=data.razon_social,
        uso_cfdi=data.uso_cfdi,
        metodo_pago=data.metodo_pago,
        subtotal=cheque.subtotal,
        iva=cheque.iva,
        total=cheque.total,
        folio=f"F-{db.query(Factura).count() + 1:04d}",
        estado="borrador",
    )
    db.add(factura)
    db.flush()
    for det in cheque.detalle:
        db.add(FacturaDetalle(
            factura_id=factura.id,
            descripcion=det.producto.nombre if det.producto else "Producto",
            cantidad=det.cantidad,
            precio=det.precio,
            importe=det.importe,
        ))
    db.commit()
    db.refresh(factura)
    return factura


@router.get("/facturas", response_model=List[FacturaOut])
def listar_facturas(db: Session = Depends(get_db)):
    return db.query(Factura).order_by(Factura.creado_en.desc()).all()

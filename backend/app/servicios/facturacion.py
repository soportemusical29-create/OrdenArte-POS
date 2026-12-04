"""Servicios de facturación: generación de PDF (hoja carta) y envío por correo (Gmail)."""
import smtplib
from email.message import EmailMessage
from email.utils import formataddr
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

USOS_CFDI = {
    "G01": "Adquisición de mercancías",
    "G03": "Gastos en general",
    "G04": "Inmuebles",
    "I01": "Construcciones",
    "I02": "Mobiliario y equipo",
    "I03": "Equipo de transporte",
    "I04": "Equipo de cómputo",
    "I05": "Dados, troqueles y herramientas",
    "I06": "Comunicaciones sociales",
    "I07": "Comida y bebida",
    "P01": "Por definir",
    "S01": "Sin efectos fiscales",
}
USOS_DISPONIBLES = ["G03", "S01"]


def _fmt_es(n):
    try:
        return f"${float(n):,.2f}"
    except Exception:
        return f"${0:.2f}"


def generar_pdf_factura(factura, detalle, tiquete=None) -> BytesIO:
    """Genera el PDF (hoja carta) de una factura y lo devuelve en memoria."""
    tiquete = tiquete or {}
    estilo = getSampleStyleSheet()
    encH = estilo["Title"]
    normal = estilo["BodyText"]
    small = estilo["BodyText"].clone("Small", fontSize=8.5)

    e = BytesIO()
    doc = SimpleDocTemplate(e, pagesize=letter,
                            rightMargin=0.9 * inch, leftMargin=0.9 * inch,
                            topMargin=0.8 * inch, bottomMargin=0.8 * inch)
    story = []

    story.append(Paragraph("DATOS PARA FACTURAR", encH))
    legendas = []
    if tiquete.get("nombre"):
        legendas.append(tiquete["nombre"])
    if tiquete.get("direccion"):
        legendas.append(tiquete["direccion"])
    if tiquete.get("telefono"):
        legendas.append(f"Tel: {tiquete['telefono']}")
    if tiquete.get("rfc"):
        legendas.append(f"RFC: {tiquete['rfc']}")
    if legendas:
        story.append(Paragraph("<br/>".join(legendas), normal))
    story.append(Spacer(1, 0.15 * inch))

    folio = factura.folio or str(factura.id)
    fecha = factura.creado_en.strftime("%d/%m/%Y %H:%M") if factura.creado_en else ""
    datos = Table(
        [[Paragraph("<b>Folio:</b>", normal), Paragraph(folio, normal),
          Paragraph("<b>Fecha:</b>", normal), Paragraph(fecha, normal)],
         [Paragraph("<b>Estado:</b>", normal), Paragraph(factura.estado or "", normal),
          Paragraph("<b>Uso CFDI:</b>", normal),
          Paragraph(f"{factura.uso_cfdi or ''} - {USOS_CFDI.get(factura.uso_cfdi or '', '')}", normal)],
          [Paragraph("<b>Forma de pago:</b>", normal), Paragraph(factura.metodo_pago or "PUE", normal),
          Paragraph("<b>UUID:</b>", normal), Paragraph(factura.uuid or "", normal)]],
        colWidths=[1.1 * inch, 2.2 * inch, 1.1 * inch, 2.4 * inch],
    )
    datos.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEABOVE", (0, 0), (-1, -1), 0.4, colors.grey),
        ("BACKGROUND", (0, 0), (-1, -1), colors.whitesmoke),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(datos)
    story.append(Spacer(1, 0.15 * inch))

    r = factura.razon_social or ""
    story.append(Paragraph("<b>DATOS DEL RECEPTOR</b>", small))
    bloc = (
        f"<b>{r}</b><br/>RFC: {factura.rfc or ''}"
        + (f"<br/>Dirección: {factura.direccion}" if factura.direccion else "")
        + (f"<br/>Email: {factura.email}" if factura.email else "")
        + (f"<br/>Teléfono: {factura.telefono}" if factura.telefono else "")
    )
    story.append(Paragraph(bloc, normal))
    story.append(Spacer(1, 0.15 * inch))

    filas = [["Cantidad", "Descripción", "Precio", "Importe"]]
    for d in detalle:
        filas.append([
            str(d.cantidad), d.descripcion,
            _fmt_es(d.precio), _fmt_es(d.importe),
        ])
    tabla = Table(filas, colWidths=[1.0 * inch, 3.4 * inch, 1.4 * inch, 1.4 * inch])
    tabla.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8712A")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
        ("ALIGN", (0, 0), (0, -1), "CENTER"),
        ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(tabla)
    story.append(Spacer(1, 0.15 * inch))

    filas_totales = [
        [Paragraph("<b>Subtotal:</b>", normal), Paragraph(_fmt_es(factura.subtotal), normal)],
        [Paragraph("<b>IVA (16%):</b>", normal), Paragraph(_fmt_es(factura.iva), normal)],
    ]
    if (getattr(factura, "propina", 0) or 0) > 0:
        filas_totales.append(
            [Paragraph("<b>Propina:</b>", normal), Paragraph(_fmt_es(factura.propina), normal)]
        )
    filas_totales.append(
        [Paragraph("<b>TOTAL:</b>", normal), Paragraph(_fmt_es(factura.total), normal)]
    )
    totales = Table(filas_totales, colWidths=[6.0 * inch, 1.2 * inch])
    totales.setStyle(TableStyle([
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(totales)

    cfg = tiquete.get("facturacion") or {}
    info_filas = []
    portal = cfg.get("portal_url") or cfg.get("factura_en")
    if portal:
        info_filas.append(["Factura en:", portal])
    if cfg.get("dias_vigencia"):
        info_filas.append(["Días Vigencia:", cfg["dias_vigencia"]])
    if cfg.get("folio_consecutivo_desde"):
        info_filas.append(["Folio consecutivo desde:", cfg["folio_consecutivo_desde"]])
    if info_filas:
        story.append(Spacer(1, 0.25 * inch))
        info = Table(
            [[Paragraph("<b>INFORMACIÓN DE FACTURACIÓN</b>", small)]] + info_filas,
            colWidths=[2.0 * inch, 5.2 * inch],
        )
        info.setStyle(TableStyle([
            ("SPAN", (0, 0), (1, 0)),
            ("BACKGROUND", (0, 0), (-1, -1), colors.whitesmoke),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]))
        story.append(info)

    if tiquete.get("pie"):
        story.append(Spacer(1, 0.2 * inch))
        story.append(Paragraph(tiquete["pie"], small))

    doc.build(story)
    e.seek(0)
    return e


def enviar_archivos_email(
    destino: str, asunto: str, cuerpo: str, config: dict,
    pdf_bytes=None, xml_bytes=None, nombre_base: str = "factura",
    nombre_receptor: str = "",
) -> tuple[bool, str]:
    """Envía un correo con PDF/XML adjuntos al cliente y copia al restaurante."""
    remitente = (config.get("email_restaurante") or "").strip()
    password = (config.get("email_password") or "").strip()
    restaurante = (config.get("email_restaurante") or "").strip()
    destino = (destino or "").strip()

    if not remitente or not password:
        return False, "Falta configurar el email y contraseña Gmail en Configuración"
    if not destino and not restaurante:
        return False, "No hay email del cliente ni del restaurante"

    smtp_host = config.get("smtp_host") or "smtp.gmail.com"
    smtp_puerto = int(config.get("smtp_puerto") or 587)

    msg = EmailMessage()
    msg["Subject"] = asunto
    msg["From"] = formataddr((nombre_receptor or restaurante or "OrdenArte", remitente))
    if destino:
        msg["To"] = destino
    cc = restaurante if restaurante and restaurante != remitente else None
    if cc:
        msg["Cc"] = cc
    msg.set_content(cuerpo)

    if pdf_bytes is not None:
        if hasattr(pdf_bytes, "getvalue"):
            pdf_bytes = pdf_bytes.getvalue()
        msg.add_attachment(pdf_bytes, maintype="application", subtype="pdf",
                           filename=f"{nombre_base}.pdf")
    if xml_bytes:
        if hasattr(xml_bytes, "getvalue"):
            xml_bytes = xml_bytes.getvalue()
        if isinstance(xml_bytes, str):
            xml_bytes = xml_bytes.encode("utf-8")
        msg.add_attachment(xml_bytes, maintype="application", subtype="xml",
                           filename=f"{nombre_base}.xml")

    try:
        server = smtplib.SMTP(smtp_host, smtp_puerto, timeout=15)
        server.starttls()
        server.login(remitente, password)
        server.send_message(msg)
        server.quit()
        return True, "Enviado"
    except smtplib.SMTPAuthenticationError as e:
        return False, ("Gmail rechazó el usuario/contraseña. Usa una 'Contraseña de aplicación' de 16 "
                       "caracteres (con Verificación en 2 pasos activada), no tu contraseña normal. "
                       f"Detalle: {str(e.smtp_error)[:80]}")
    except smtplib.SMTPServerDisconnected:
        return False, ("Gmail cerró la conexión durante el login. Casi siempre significa que la contraseña "
                       "no es una 'Contraseña de aplicación' de 16 caracteres. Actívala en "
                       "https://myaccount.google.com/apppasswords y pégala en Configuración.")
    except Exception as e:
        return False, f"Error al enviar: {str(e)[:160]}"


def enviar_factura_email(factura, pdf_bytes, config) -> tuple[bool, str]:
    """Envía la factura (PDF adjunto) por Gmail al cliente y copia al restaurante."""
    return enviar_archivos_email(
        destino=(factura.email or "").strip(),
        asunto=f"Datos para facturar {factura.folio} - {factura.razon_social or ''}".strip(),
        cuerpo=(
            f"Hola {factura.razon_social or ''},\n\n"
            f"Adjuntamos sus datos para facturar (folio {factura.folio}) por un total de ${float(factura.total):,.2f}.\n\n"
            f"Gracias por su preferencia."
        ),
        config=config,
        pdf_bytes=pdf_bytes,
        nombre_base=f"datos_para_facturar_{factura.folio}",
        nombre_receptor=factura.razon_social or "",
    )
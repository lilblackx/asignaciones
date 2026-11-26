# Hace el video de la cámara de prueba del escáner: un QR con el texto dado, del tamaño que cabe en el recuadro guía.
# Uso: python scripts/auditoria-diseno/camara-qr.py HWTC1A2B3C4D C:/temp/camara-ok.mjpeg  y luego  AUDITORIA_VIDEO=C:/temp/camara-ok.mjpeg npm run auditar:diseno -- --escenario tecnico2 --pantalla lista,pf-orden,pf-equipo,pf-equipo-errores,escaner-camara
# (HWTC1A2B3C4D sale 'Código leído'; A1B2C3D4E5F6, la MAC, sale 'Ese no es el PON S/N').
import json, subprocess, sys, io
from pathlib import Path
from PIL import Image
texto, salida = sys.argv[1], sys.argv[2]
filas = json.loads(subprocess.check_output(['node', str(Path(__file__).with_name('qr-matriz.mjs')), texto]))
n = len(filas); celda = 6; borde = 3
lado = (n + 2 * borde) * celda
qr = Image.new('L', (lado, lado), 255)
px = qr.load()
for y, f in enumerate(filas):
    for x, v in enumerate(f):
        if v:
            for dy in range(celda):
                for dx in range(celda):
                    px[(x + borde) * celda + dx, (y + borde) * celda + dy] = 0
cuadro = Image.new('RGB', (1280, 720), (70, 70, 70))
qr = qr.convert('RGB')
cuadro.paste(qr, ((1280 - lado) // 2, (720 - lado) // 2))
b = io.BytesIO(); cuadro.save(b, 'JPEG', quality=92)
open(salida, 'wb').write(b.getvalue() * 20)
print(lado)

import { useEffect, useRef, useState } from 'react';
import { comprimirFoto } from '../lib/fotosOrden';
import { noEsImagen } from '../utils/detallesOrden';

// Las fotos que se van eligiendo, en el orden en que se ven: lo ya guardado y lo recién elegido. Una foto nueva pasa de 'preparando' (se está reduciendo) a 'lista' (ya reducida, con su miniatura local)
// o a 'error' (el teléfono no la pudo abrir). El estado vive en quien use el hook (ver components/SelectorFotos para la parte visible), así no se pierde al cambiar de paso en un formulario.
let contador = 0;
const nuevoId = () => { contador += 1; return `foto-${contador}`; };

export function useFotosElegidas(iniciales, maximo, textoLleno) {
  const [fotos, setFotos] = useState(() => (iniciales || []).map((f) => ({ id: nuevoId(), tipo: 'guardada', ruta: f.ruta, bytes: f.bytes })));
  const [aviso, setAviso] = useState('');
  const vigentes = useRef([]);
  const cola = useRef(Promise.resolve());
  const montado = useRef(true);
  useEffect(() => { vigentes.current = fotos; });
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; vigentes.current.forEach((f) => { if (f.url) URL.revokeObjectURL(f.url); }); };
  }, []);

  const cambiar = (siguiente) => {
    fotos.filter((f) => f.url && !siguiente.some((s) => s.id === f.id)).forEach((f) => URL.revokeObjectURL(f.url));
    setFotos(siguiente);
  };

  // Reduce una foto recién elegida, de a una (en un teléfono modesto, varias a la vez agotan la memoria), y deja su miniatura liviana. Si la quitaron mientras tanto, se descarta.
  const preparar = (id, archivo) => {
    cola.current = cola.current.then(async () => {
      let resultado;
      try {
        const blob = await comprimirFoto(archivo);
        resultado = { estado: 'lista', blob, url: URL.createObjectURL(blob), archivo: null, mensaje: '' };
      } catch (e) {
        console.error('No se pudo preparar una foto:', e);
        resultado = { estado: 'error', archivo: null, mensaje: e?.message?.startsWith('No se pudo') ? e.message : 'No se pudo leer esta foto. Quítala y toma otra.' };
      }
      if (!montado.current || !vigentes.current.some((f) => f.id === id)) { if (resultado.url) URL.revokeObjectURL(resultado.url); return; }
      setFotos((actuales) => actuales.map((f) => (f.id === id ? { ...f, ...resultado } : f)));
    });
  };
  const crear = (archivo) => {
    const foto = { id: nuevoId(), tipo: 'nueva', estado: 'preparando', archivo };
    preparar(foto.id, archivo);
    return foto;
  };

  // `indice`: la foto que se está cambiando por otra, o null si se agregan.
  const agregar = (elegidas, indice = null) => {
    if (!elegidas.length) return;
    // Solo se rechaza lo que dice no ser una imagen (un PDF, un video): hay apps que entregan la foto sin tipo y esas se intentan abrir.
    const imagenes = elegidas.filter((a) => !noEsImagen(a));
    const avisoNoImagen = imagenes.length < elegidas.length ? 'Solo se pueden subir fotos.' : '';
    // Cambiar una foto: la nueva ocupa su lugar.
    if (indice !== null && imagenes.length) {
      setAviso(avisoNoImagen);
      cambiar(fotos.map((f, i) => (i === indice ? crear(imagenes[0]) : f)));
      return;
    }
    const sobran = fotos.length + imagenes.length - maximo;
    setAviso(avisoNoImagen || (sobran > 0 ? textoLleno : ''));
    const aceptadas = imagenes.slice(0, Math.max(0, maximo - fotos.length));
    cambiar([...fotos, ...aceptadas.map(crear)]);
  };

  const quitar = (indice) => cambiar(fotos.filter((_, k) => k !== indice));
  const preparando = fotos.some((f) => f.estado === 'preparando');
  const conError = fotos.filter((f) => f.estado === 'error').length;
  // La lista final en orden: { tipo: 'guardada', ruta, bytes } (ya está en el bucket) o { tipo: 'nueva', blob } (hay que subirla).
  const paraSubir = () => fotos.map(({ tipo, ruta, bytes, blob }) => (tipo === 'guardada' ? { tipo, ruta, bytes } : { tipo, blob }));

  return { fotos, aviso, setAviso, agregar, quitar, preparando, conError, paraSubir, maximo, montado };
}

export const textoFotosConError = (n) => `${n === 1 ? 'Una foto no se pudo abrir' : `${n} fotos no se pudieron abrir`}: quítala${n === 1 ? '' : 's'} (con la X) o cámbiala${n === 1 ? '' : 's'} por otra.`;

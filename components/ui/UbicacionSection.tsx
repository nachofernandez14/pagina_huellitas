import { MapPin } from 'lucide-react';
import styles from './UbicacionSection.module.css';

const MAPS_PLACE_URL =
  'https://www.google.com/maps/place/Huellitas+PetShop/data=!4m2!3m1!1s0x0:0xa40ff6f0417fbae?sa=X&ved=1t:2428&ictx=111';
const MAPS_EMBED_URL = 'https://maps.google.com/maps?cid=738871191163894702&output=embed';

export default function UbicacionSection() {
  return (
    <section className={`section ${styles.section}`}>
      <div className="container">
        <h2 className="section-title text-center">Dónde estamos</h2>
        <p className="section-subtitle text-center">Visitanos en Guaymallén, Mendoza</p>
        <div className={styles.card}>
          <div className={styles.info}>
            <p className={styles.address}>
              <MapPin size={20} strokeWidth={1.5} />
              Av. Bandera de los Andes 10572, Guaymallén, Mendoza, Argentina
            </p>
            <a href={MAPS_PLACE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              Cómo llegar
            </a>
          </div>
          <iframe
            title="Ubicación de Huellitas Petshop en Google Maps"
            src={MAPS_EMBED_URL}
            className={styles.map}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>
    </section>
  );
}

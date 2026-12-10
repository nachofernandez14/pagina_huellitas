import Image from 'next/image';
import styles from './MarcasSection.module.css';

const MARCAS = [
  { nombre: 'Agility',      img: '/images/marcas/agility.webp'       },
  { nombre: 'Biomax',       img: '/images/marcas/biomax.webp'        },
  { nombre: 'Canfeed',      img: '/images/marcas/canfeed.webp'        },
  { nombre: 'Cat Chow',     img: '/images/marcas/cat_chow.webp'       },
  { nombre: 'Dog Selection',img: '/images/marcas/dog_selection.webp'  },
  { nombre: 'Essential',    img: '/images/marcas/essential.webp'      },
  { nombre: 'Exact',        img: '/images/marcas/exact.webp'          },
  { nombre: 'Gati',         img: '/images/marcas/gati.webp'           },
  { nombre: 'Gooster',      img: '/images/marcas/gooster.webp'        },
  { nombre: 'Gran Campeón', img: '/images/marcas/gran_campeon.webp'   },
  { nombre: 'Ken-L',        img: '/images/marcas/ken-l.webp'          },
  { nombre: 'Estampa',      img: '/images/marcas/logo-estampa3.webp'  },
  { nombre: 'Instinto',     img: '/images/marcas/Logo_instinto.webp'  },
  { nombre: 'Nutribon',     img: '/images/marcas/nutribon.webp'      },
  { nombre: 'Optimun',      img: '/images/marcas/optimun.webp'        },
  { nombre: 'Pedigree',     img: '/images/marcas/pedigree-logo.webp'  },
  { nombre: 'Sabrositos',   img: '/images/marcas/sabrositos.webp'    },
  { nombre: 'Sieger',       img: '/images/marcas/sieger.webp'         },
  { nombre: 'Upper',        img: '/images/marcas/upper.webp'          },
  { nombre: 'Vagoneta',     img: '/images/marcas/VAGONETA-LOGO.webp'  },
  { nombre: 'Voraz',        img: '/images/marcas/voraz.webp'          },
  { nombre: 'Whiskas',      img: '/images/marcas/whiskas.webp'        },
];

export default function MarcasSection() {
  return (
    <section className={styles.marcasSection}>
      <div className="container">
        <h2 className={`section-title text-center ${styles.marcasTitle}`}>Marcas que trabajamos</h2>
        <div className={styles.marcasTrack}>
          {MARCAS.map((marca) => (
            <div key={marca.nombre} className={styles.marcaItem}>
              <Image
                src={marca.img}
                alt={marca.nombre}
                width={130}
                height={70}
                style={{ objectFit: 'contain', width: '100%', height: '100%' }}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

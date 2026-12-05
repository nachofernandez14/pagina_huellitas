'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styles from './NuevoPedidoAlert.module.css';

const POLL_MS = 20000;

interface NuevoPedido {
  id: string;
  created_at: string;
  total: number;
  guest_nombre: string | null;
  forma_pago: string | null;
  tipo_entrega: 'retiro' | 'envio' | null;
  items: number;
}

function formatPrice(n: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
}

function playAlertSound() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    // El navegador puede bloquear el audio hasta que el usuario interactúe con la página.
  }
}

export default function NuevoPedidoAlert() {
  const [pendientes, setPendientes] = useState<NuevoPedido[]>([]);
  const sinceRef = useRef<string>(new Date().toISOString());
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch(`/api/admin/orders/nuevos?since=${encodeURIComponent(sinceRef.current)}`, {
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data: { orders: NuevoPedido[]; serverTime: string } = await res.json();
        const nuevos = data.orders.filter((o) => !seenRef.current.has(o.id));
        sinceRef.current = data.serverTime;
        if (nuevos.length === 0) return;
        nuevos.forEach((o) => seenRef.current.add(o.id));
        setPendientes((prev) => [...nuevos, ...prev]);
        playAlertSound();
      } catch {
        // Si falla la consulta, se reintenta en el próximo ciclo.
      }
    }

    const id = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const base = document.title.replace(/^🔔 \(\d+\) /, '');
    document.title = pendientes.length > 0 ? `🔔 (${pendientes.length}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [pendientes.length]);

  if (pendientes.length === 0) return null;

  const ultimo = pendientes[0];
  const cantidad = pendientes.length;

  return (
    <div className={styles.overlay} role="alertdialog" aria-live="assertive" aria-label="Nuevo pedido">
      <div className={styles.card}>
        <div className={styles.icon} aria-hidden="true">🛎️</div>
        <h2 className={styles.title}>
          {cantidad === 1 ? '¡NUEVO PEDIDO!' : `¡${cantidad} PEDIDOS NUEVOS!`}
        </h2>
        <p className={styles.detail}>
          {cantidad === 1 ? (
            <>
              <strong>{ultimo.guest_nombre ?? 'Cliente web'}</strong> · {formatPrice(ultimo.total)}
            </>
          ) : (
            <>Último: <strong>{ultimo.guest_nombre ?? 'Cliente web'}</strong> · {formatPrice(ultimo.total)}</>
          )}
        </p>
        <p className={styles.meta}>
          {ultimo.items} producto{ultimo.items === 1 ? '' : 's'} ·{' '}
          {ultimo.forma_pago === 'efectivo' ? 'Efectivo al recibir' : 'Mercado Pago aprobado'} ·{' '}
          {ultimo.tipo_entrega === 'envio' ? 'Envío a domicilio' : 'Retiro en local'}
        </p>
        <div className={styles.actions}>
          <Link href="/admin/pedidos" className={styles.primary} onClick={() => setPendientes([])}>
            Ver pedidos
          </Link>
          <button type="button" className={styles.secondary} onClick={() => setPendientes([])}>
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}

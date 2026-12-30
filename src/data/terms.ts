export interface TermItem {
  text: string;
  emphasis?: 'strong' | 'fee';
  beforeFee?: string;
  feeText?: string;
  afterFee?: string;
}

export interface TermSection {
  id: string;
  title: string;
  items: TermItem[];
}

export const TERMS_VERSION = '2026.1';

export const TERM_SECTIONS: TermSection[] = [
  {
    id: 'pagos',
    title: '1. Pagos de Pedidos',
    items: [
      {
        text: 'Primero se debe confirmar la compra; si no está confirmada, no está hecha.',
      },
      {
        text: 'Todos los pagos son inmediatos una vez confirmados (apartado o completo). No se aparta de palabra.',
      },
      {
        text: 'Tiendas como Weverse o Mercari tienen alta demanda; los pagos deben ser rápidos salvo indicación contraria.',
      },
      {
        text: 'Algunos pedidos pueden tardar más de lo estimado. Es obligatorio estar en los grupos de WhatsApp o Facebook.',
      },
      {
        text: 'Cerrado el pedido no se aceptan más pagos ni reembolsos. NO HAY CANCELACIONES BAJO NINGUNA CIRCUNSTANCIA.',
        emphasis: 'strong',
      },
    ],
  },
  {
    id: 'ems',
    title: '2. EMS, Aduanas y Parcialidades',
    items: [
      {
        text: 'EMS, envíos internacionales y cargos aduanales corren por cuenta del comprador.',
      },
      {
        text: 'Si no se pagan: tienes 5 días para cubrirlos.',
      },
      {
        text: 'Después aplica multa de $15 MXN por día.',
        emphasis: 'fee',
        beforeFee: 'Después aplica multa de ',
        feeText: '$15 MXN por día',
        afterFee: '.',
      },
      {
        text: 'Al vencer el plazo, la mercancía pasa a stock sin derecho a reembolso. Si no puedes pagar, comunícate con la administradora para evaluar opciones (no garantiza solución).',
      },
    ],
  },
  {
    id: 'cancelaciones',
    title: '3. Cancelaciones y Reembolsos',
    items: [
      {
        text: 'PAGADO NO HAY REEMBOLSOS.',
        emphasis: 'strong',
      },
      {
        text: 'Solo hay reembolso si la administradora cancela el pedido o el seller deja el producto fuera de stock.',
      },
      {
        text: 'No hay reembolsos por falta de pago, cancelación del cliente, estafas de sellers ni pedidos ya cerrados o comprados.',
      },
      {
        text: 'No se aceptan cancelaciones si ya se llenó claim, compartido o pasó la fecha de pago.',
      },
    ],
  },
  {
    id: 'responsabilidad',
    title: '4. Responsabilidad y Conducta',
    items: [
      {
        text: 'No nos hacemos responsables por estafas de sellers (Corea, Japón u otros). El comprador debe estar al pendiente de su producto.',
      },
      {
        text: 'Si eres menor de edad, es tu responsabilidad contar con permiso de padres o tutores.',
      },
      {
        text: 'Nos reservamos el derecho de venta ante faltas de respeto a la admin, problemas con otros compradores o incumplimiento reiterado de reglas.',
      },
    ],
  },
  {
    id: 'saldo',
    title: '5. Saldo a Favor',
    items: [
      {
        text: 'Aplica solo cuando no se pudieron comprar productos porque el seller no contestó o ya no había stock antes de comprar.',
      },
      {
        text: 'Puedes usarlo para otros productos, EMS, aduana o envíos domésticos enviando DM a las administradoras.',
      },
      {
        text: 'Una vez ingresado como saldo a favor, no puedes solicitar reembolso en efectivo.',
        emphasis: 'strong',
      },
    ],
  },
  {
    id: 'ceder',
    title: '6. Ceder Espacio en Pedidos',
    items: [
      {
        text: 'Debes buscar con quién ceder el espacio (solo dentro del pedido, no de venta) y avisar a la admin antes.',
      },
      {
        text: 'Si vendiste tus artículos antes de tenerlos en mano, no presiones a la administración; nuestra responsabilidad es solo contigo.',
      },
      {
        text: 'No hacemos tratos con terceros ni dividimos envíos: todo artículo se envía a la persona registrada en masterlist.',
      },
    ],
  },
];

export const PROXY_STORES = [
  'Weverse Shop',
  'Mercari Japón',
  'Bunjang',
  'Ktown4u',
  'Yahoo Auctions JP',
  'Otra tienda internacional',
] as const;

export type ProxyStore = (typeof PROXY_STORES)[number];

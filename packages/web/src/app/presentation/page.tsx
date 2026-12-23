import type { Metadata } from 'next';
import { Presentation } from '@/components/presentation/presentation';

export const metadata: Metadata = {
  title: 'TradeXLabel — Plateforme de trading white-label pour brokers',
  description:
    "Infrastructure clé en main pour lancer un broker : terminal de trading, back-office, CRM, moteur d'exécution A-Book / B-Book, dealing desk et prix temps réel.",
};

export default function PresentationPage() {
  return <Presentation />;
}

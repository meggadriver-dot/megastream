import React, { useEffect, useState } from 'react';
import { Check, Crown, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatBrlCurrency } from '../../shared/catalogUtils';
import type { PlanId, SubscriptionPlan, SubscriptionRecord } from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';

export function PlansPage() {
  const { firebaseUser, profile, activeProfile } = useAuth();
  const locale = (activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR').toLowerCase();
  const tx = (pt: string, en: string, es: string = pt) => locale.startsWith('en') ? en : locale.startsWith('es') ? es : pt;
  const planName = (id: string, fallback: string) => {
    const names: Record<string, string> = {
      monthly: tx('Mensal', 'Monthly', 'Mensual'),
      quarterly: tx('Trimestral', 'Quarterly', 'Trimestral'),
      annual: tx('Anual', 'Annual', 'Anual'),
    };
    return names[id] || fallback;
  };
  const planSubtitle = (id: string, fallback: string) => {
    const subtitles: Record<string, string> = {
      monthly: tx('Flexibilidade total para começar', 'Full flexibility to get started', 'Flexibilidad total para empezar'),
      quarterly: tx('Mais popular · Melhor custo-benefício', 'Most popular · Best value', 'Más popular · Mejor relación calidad-precio'),
      annual: tx('Experiência definitiva o ano inteiro', 'The ultimate experience all year long', 'La experiencia definitiva durante todo el año'),
    };
    return subtitles[id] || fallback;
  };
  const planBilling = (id: string, fallback: string) => {
    const billing: Record<string, string> = {
      monthly: tx('R$ 29,90 / mês', 'BRL 29.90 / month', 'BRL 29,90 / mes'),
      quarterly: tx('R$ 59,90 / 3 meses', 'BRL 59.90 / 3 months', 'BRL 59,90 / 3 meses'),
      annual: tx('R$ 199,90 / ano', 'BRL 199.90 / year', 'BRL 199,90 / año'),
    };
    return billing[id] || fallback;
  };
  const planBenefit = (benefit: string) => {
    const benefits: Record<string, string> = {
      'Acesso completo ao catálogo de filmes e séries': tx('Acesso completo ao catálogo de filmes e séries', 'Full access to the movie and series catalog', 'Acceso completo al catálogo de películas y series'),
      'IA Inteligente com recomendações personalizadas': tx('IA Inteligente com recomendações personalizadas', 'Smart AI with personalized recommendations', 'IA inteligente con recomendaciones personalizadas'),
      'Sincronização de Minha Lista e Histórico na nuvem': tx('Sincronização de Minha Lista e Histórico na nuvem', 'Cloud sync for My List and watch history', 'Sincronización en la nube de Mi Lista e historial'),
      'Sem fidelidade — cancele quando desejar': tx('Sem fidelidade — cancele quando desejar', 'No commitment — cancel anytime', 'Sin permanencia: cancela cuando quieras'),
      'Economize 33% comparado ao plano mensal': tx('Economize 33% comparado ao plano mensal', 'Save 33% compared with the monthly plan', 'Ahorra un 33% frente al plan mensual'),
      'Acesso completo em smartphones, tablets e TVs': tx('Acesso completo em smartphones, tablets e TVs', 'Full access on smartphones, tablets, and TVs', 'Acceso completo en móviles, tabletas y televisores'),
      'Listas personalizadas ilimitadas com IA': tx('Listas personalizadas ilimitadas com IA', 'Unlimited personalized AI lists', 'Listas personalizadas ilimitadas con IA'),
      'Prioridade nos novos recursos da plataforma': tx('Prioridade nos novos recursos da plataforma', 'Priority access to new platform features', 'Acceso prioritario a nuevas funciones de la plataforma'),
      'Equivalente a mais de 2 meses grátis no ano': tx('Equivalente a mais de 2 meses grátis no ano', 'Equivalent to more than 2 months free per year', 'Equivale a más de 2 meses gratis al año'),
      'Todos os 5 temas exclusivos desbloqueados': tx('Todos os 5 temas exclusivos desbloqueados', 'All 5 exclusive themes unlocked', 'Los 5 temas exclusivos desbloqueados'),
      'Suporte prioritário e canais autorizados ao vivo': tx('Suporte prioritário e canais autorizados ao vivo', 'Priority support and authorized live channels', 'Soporte prioritario y canales en vivo autorizados'),
      'Controle parental e múltiplos perfis de acesso': tx('Controle parental e múltiplos perfis de acesso', 'Parental controls and multiple user profiles', 'Control parental y múltiples perfiles de acceso'),
    };
    return benefits[benefit] || benefit;
  };
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<PlanId | null>(null);

  useEffect(() => {
    apiRequest<{ items: SubscriptionPlan[] }>('/api/plans')
      .then((res) => setPlans(res.items))
      .catch(() => {});

    if (firebaseUser) {
      apiRequest<{ subscription: SubscriptionRecord | null }>('/api/users/me')
        .then((res) => setSubscription(res.subscription))
        .catch(() => {});
    }
  }, [firebaseUser]);

  const handleSelectPlan = async (planId: Exclude<PlanId, 'free'>) => {
    if (!firebaseUser) {
      setFeedback(tx('Entre na sua conta primeiro para registrar sua intenção de assinatura.', 'Sign in first to register your subscription intent.', 'Inicia sesión primero para registrar tu intención de suscripción.'));
      return;
    }
    setSubmitting(planId);
    setFeedback(null);
    try {
      const record = await apiRequest<SubscriptionRecord>('/api/subscriptions/select', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      setSubscription(record);
      setFeedback(record.gatewayNotice);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : tx('Erro ao selecionar plano.', 'Could not select the plan.', 'No se pudo seleccionar el plan.'));
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="text-center space-y-2 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Crown className="w-4 h-4" />
          {tx('Planos e Assinaturas', 'Plans and Subscriptions', 'Planes y suscripciones')}
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white [text-wrap:balance]">
          {tx('Escolha o plano ideal para você', 'Choose the right plan for you', 'Elige el plan ideal para ti')}
        </h1>
        <p className="text-sm sm:text-base text-slate-300">
          {tx('Controle transparente de assinatura, benefícios, vencimento e integração preparada para gateway de pagamento.', 'Transparent subscription management, benefits, billing dates, and payment gateway integration readiness.', 'Gestión transparente de suscripciones, beneficios, vencimientos e integración con pasarela de pago.')}
        </p>
      </div>

      {subscription && (
        <div className="ms-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 border-sky-400/30">
          <div>
            <p className="text-xs text-slate-400">{tx('Status da Assinatura', 'Subscription Status', 'Estado de la suscripción')}</p>
            <p className="text-sm font-semibold text-white">
              {tx('Plano selecionado:', 'Selected plan:', 'Plan seleccionado:')} <span className="text-sky-300 uppercase">{subscription.planId}</span> ·{' '}
              {subscription.status === 'pending_gateway'
                ? tx('Aguardando integração do gateway', 'Awaiting payment gateway integration', 'Esperando la integración de la pasarela')
                : subscription.status}
            </p>
          </div>
          {subscription.expiresAt && (
            <p className="text-xs text-slate-300 font-mono-tabular">
              {tx('Ciclo previsto até', 'Billing cycle through', 'Ciclo previsto hasta')} {new Date(subscription.expiresAt).toLocaleDateString(locale.startsWith('en') ? 'en-US' : locale.startsWith('es') ? 'es-ES' : 'pt-BR')}
            </p>
          )}
        </div>
      )}

      {feedback && (
        <div role="status" className="ms-glass rounded-2xl p-4 flex items-start gap-3 text-sm text-sky-200">
          <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
          <p>{feedback}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {plans.map((plan) => (
          <article
            key={plan.id}
            className={`ms-glass rounded-3xl p-6 flex flex-col justify-between space-y-6 ${
              plan.popular ? 'ring-2 ring-sky-400 ms-glow' : ''
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">{planName(plan.id, plan.name)}</h2>
                {plan.popular && (
                  <span className="text-xs font-semibold text-sky-300">{tx('Mais Popular', 'Most Popular', 'Más popular')}</span>
                )}
              </div>
              <p className="text-xs text-slate-400">{planSubtitle(plan.id, plan.subtitle)}</p>

              <div className="pt-2">
                <span className="font-display text-3xl font-extrabold text-white font-mono-tabular">
                  {formatBrlCurrency(plan.priceBrl)}
                </span>
                <p className="text-xs text-slate-400 mt-1">{planBilling(plan.id, plan.billingLabel)}</p>
              </div>

              <ul className="space-y-2.5 pt-2">
                {plan.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200">
                    <Check className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{planBenefit(b)}</span>
                  </li>
                ))}
              </ul>
            </div>

            {firebaseUser ? (
              <button
                type="button"
                disabled={submitting === plan.id}
                onClick={() => handleSelectPlan(plan.id)}
                className="w-full h-11 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--ms-accent)' }}
              >
                {submitting === plan.id ? tx('Registrando...', 'Submitting...', 'Registrando...') : `${tx('Selecionar', 'Select', 'Seleccionar')} ${plan.name}`}
              </button>
            ) : (
              <Link
                to="/login"
                className="w-full h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center"
                style={{ backgroundColor: 'var(--ms-accent)' }}
              >
                {tx('Entrar para Assinar', 'Sign in to Subscribe', 'Inicia sesión para suscribirte')}
              </Link>
            )}
          </article>
        ))}
      </div>

      <p className="text-center text-xs text-slate-400">
        {tx('Ambiente preparado para checkout real via Stripe ou Mercado Pago. Nenhum pagamento fictício é processado nesta etapa.', 'Ready for real checkout through Stripe or Mercado Pago. No simulated payments are processed at this stage.', 'Entorno preparado para pagos reales mediante Stripe o Mercado Pago. En esta etapa no se procesan pagos ficticios.')}
      </p>
    </div>
  );
}

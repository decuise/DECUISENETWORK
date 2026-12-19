import React from 'react';
import { OrderStatus } from '@decuise/shared-types';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}) => {
  const classes = [
    'dec-btn',
    `dec-btn-${variant}`,
    size === 'sm' ? 'dec-btn-sm' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button className={classes} disabled={disabled || loading} {...props}>
      {loading ? 'Please wait...' : children}
    </button>
  );
};

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ title, subtitle, action, children, className = '', style }) => (
  <section className={`dec-card ${className}`} style={style}>
    {(title || action) && (
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          {title && <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h3>}
          {subtitle && (
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--dec-text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Input: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }
> = ({ label, error, id, ...props }) => (
  <div className="dec-field">
    {label && (
      <label className="dec-label" htmlFor={id}>
        {label}
      </label>
    )}
    <input id={id} className="dec-input" {...props} />
    {error && <span className="dec-error-text">{error}</span>}
  </div>
);

export const Select: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string }
> = ({ label, error, id, children, ...props }) => (
  <div className="dec-field">
    {label && (
      <label className="dec-label" htmlFor={id}>
        {label}
      </label>
    )}
    <select id={id} className="dec-select" {...props}>
      {children}
    </select>
    {error && <span className="dec-error-text">{error}</span>}
  </div>
);

export const Textarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string }
> = ({ label, error, id, ...props }) => (
  <div className="dec-field">
    {label && (
      <label className="dec-label" htmlFor={id}>
        {label}
      </label>
    )}
    <textarea id={id} className="dec-textarea" rows={3} {...props} />
    {error && <span className="dec-error-text">{error}</span>}
  </div>
);

export const Badge: React.FC<{
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  children: React.ReactNode;
}> = ({ tone = 'default', children }) => {
  const styles: Record<string, React.CSSProperties> = {
    default: { backgroundColor: '#F3F4F6', color: '#374151' },
    primary: { backgroundColor: 'var(--dec-primary-soft)', color: 'var(--dec-primary)' },
    success: { backgroundColor: 'var(--dec-success-bg)', color: 'var(--dec-success)' },
    warning: { backgroundColor: 'var(--dec-warning-bg)', color: 'var(--dec-warning)' },
    danger: { backgroundColor: 'var(--dec-danger-bg)', color: 'var(--dec-danger)' },
    info: { backgroundColor: 'var(--dec-info-bg)', color: 'var(--dec-info)' },
  };
  return (
    <span className="dec-badge" style={styles[tone]}>
      {children}
    </span>
  );
};

export const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const upper = status.toUpperCase();
  let tone: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info' = 'default';
  if (['DELIVERED', 'ACTIVE', 'APPROVED', 'PAID', 'COMPLETED', 'ONLINE'].includes(upper)) {
    tone = 'success';
  } else if (['CANCELLED', 'REJECTED', 'FAILED', 'DEACTIVATED', 'SUSPENDED', 'OFFLINE'].includes(upper)) {
    tone = 'danger';
  } else if (['PENDING', 'PREPARING', 'PROCESSING', 'REFUND_PENDING'].includes(upper)) {
    tone = 'warning';
  } else if (['CONFIRMED', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(upper)) {
    tone = 'primary';
  }
  return <Badge tone={tone}>{status.replace(/_/g, ' ')}</Badge>;
};

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
}> = ({ label, value, hint }) => (
  <div className="dec-card">
    <div style={{ fontSize: 13, color: 'var(--dec-text-secondary)', fontWeight: 500 }}>{label}</div>
    <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6, color: 'var(--dec-text)' }}>
      {value}
    </div>
    {hint && (
      <div style={{ fontSize: 12, color: 'var(--dec-text-secondary)', marginTop: 4 }}>{hint}</div>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div
    className="dec-card"
    style={{ textAlign: 'center', padding: '40px 24px', color: 'var(--dec-text-secondary)' }}
  >
    <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--dec-text)', marginBottom: 6 }}>
      {title}
    </div>
    {description && <p style={{ margin: '0 0 16px', fontSize: 14 }}>{description}</p>}
    {action}
  </div>
);

export const LoadingSpinner: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div style={{ padding: 32, textAlign: 'center', color: 'var(--dec-text-secondary)', fontSize: 14 }}>
    {label}
  </div>
);

const LIFECYCLE_STEPS: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const OrderTimeline: React.FC<{ status: OrderStatus }> = ({ status }) => {
  if (status === 'CANCELLED') {
    return (
      <div style={{ padding: 12, backgroundColor: 'var(--dec-danger-bg)', borderRadius: 8, color: 'var(--dec-danger)', fontWeight: 600 }}>
        Order Cancelled
      </div>
    );
  }
  const activeIdx = LIFECYCLE_STEPS.indexOf(status);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {LIFECYCLE_STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        return (
          <div
            key={step}
            style={{
              flex: '1 1 110px',
              padding: '8px 10px',
              borderRadius: 8,
              border: `1px solid ${done ? 'var(--dec-primary)' : 'var(--dec-border)'}`,
              backgroundColor: done ? 'var(--dec-primary-soft)' : 'var(--dec-white)',
              color: done ? 'var(--dec-primary)' : 'var(--dec-text-secondary)',
              fontSize: 12,
              fontWeight: done ? 700 : 500,
              textAlign: 'center',
            }}
          >
            {step.replace(/_/g, ' ')}
          </div>
        );
      })}
    </div>
  );
};

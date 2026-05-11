import { motion } from 'framer-motion';

export function Card({ children, className = '', interactive = false, danger = false }) {
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
      className={`card-frame rounded-[var(--radius-md)] border ${
        danger ? 'border-[var(--negative)]' : 'border-[var(--border)]'
      } shadow-[var(--shadow-card)] ${interactive ? 'card-interactive' : ''} ${className}`}
    >
      {children}
    </motion.div>
  );
}

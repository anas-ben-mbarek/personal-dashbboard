import { motion } from 'framer-motion';

export function PageWrapper({ title, subtitle, action, children }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.25 }}
      className="page-stack grid gap-6"
    >
      {(title || action) && (
        <div className="page-header flex flex-wrap items-start justify-between gap-4">
          <div>
            {title ? <h1 className="page-title text-3xl font-semibold tracking-normal text-[var(--text-primary)]">{title}</h1> : null}
            {subtitle ? <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p> : null}
          </div>
          {action}
        </div>
      )}
      <motion.div
        variants={{
          hidden: {},
          show: { transition: { staggerChildren: 0.04 } }
        }}
        initial="hidden"
        animate="show"
        className="grid gap-5"
      >
        {children}
      </motion.div>
    </motion.main>
  );
}

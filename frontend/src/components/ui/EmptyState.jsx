/** Centered placeholder for screens and lists without content. */
const EmptyState = ({ icon, title, description, children }) => (
  <div className="page-center">
    {icon}
    <div>
      <p style={{ color: 'var(--text-main)', fontWeight: 600 }}>{title}</p>
      {description && <p className="small">{description}</p>}
    </div>
    {children}
  </div>
);

export default EmptyState;

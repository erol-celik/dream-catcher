/** Round, icon-only button. `label` is required: it is the only accessible name. */
const IconButton = ({ label, danger = false, className = '', children, ...props }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`icon-btn ${danger ? 'icon-btn--danger' : ''} ${className}`.trim()}
    {...props}
  >
    {children}
  </button>
);

export default IconButton;

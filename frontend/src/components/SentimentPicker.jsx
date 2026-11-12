import { SENTIMENTS, USER_SENTIMENTS } from '../constants/sentiments';

const SentimentPicker = ({ value, onChange }) => (
  <div className="sentiment-picker" role="radiogroup" aria-label="Rüyanın sende bıraktığı his">
    {USER_SENTIMENTS.map((key) => {
      const { Icon, label, color } = SENTIMENTS[key];
      const active = value === key;
      return (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={active}
          aria-label={label}
          className="sentiment-option"
          onClick={() => onChange(key)}
        >
          <Icon size={32} color={active ? color : 'currentColor'} aria-hidden="true" />
          <span>{label}</span>
        </button>
      );
    })}
  </div>
);

export default SentimentPicker;

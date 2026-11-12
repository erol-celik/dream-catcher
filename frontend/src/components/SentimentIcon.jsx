import { getSentiment } from '../constants/sentiments';

const SentimentIcon = ({ sentiment, size = 20 }) => {
  const { Icon, color, label } = getSentiment(sentiment);
  return <Icon size={size} color={color} role="img" aria-label={label} />;
};

export default SentimentIcon;

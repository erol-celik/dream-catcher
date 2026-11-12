// Runs once before workers start so every test sees the same timezone.
export default function setup() {
  process.env.TZ = 'Europe/Istanbul';
}

const TZ = 'Africa/Tunis';

export function formatPickup(start: Date, end: Date): string {
  const day = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: TZ });
  const time = (d: Date) =>
    d.toLocaleTimeString('fr-FR', {
      timeZone: TZ,
      hour: '2-digit',
      minute: '2-digit',
    });

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  let label: string;
  if (day(start) === day(now)) label = 'Aujourd’hui';
  else if (day(start) === day(tomorrow)) label = 'Demain';
  else label = day(start);

  return `${label} ${time(start)} - ${time(end)}`;
}

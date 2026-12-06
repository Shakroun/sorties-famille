import { render, screen } from '@testing-library/react-native';
import { EventCard } from '../src/components/EventCard';
import { makeEvent } from '../test-utils/makeEvent';

jest.mock('expo-router', () => ({ Link: ({ children }: any) => children }));

it('shows "Prix non précisé" and "Âge non précisé" when null', async () => {
  await render(<EventCard event={makeEvent()} />);
  expect(screen.getByText('Prix non précisé')).toBeTruthy();
  expect(screen.getByText('Âge non précisé')).toBeTruthy();
});

it('shows Gratuit, age range and the short Paris date', async () => {
  await render(<EventCard event={makeEvent({ is_free: true, price_min: 0, age_min: 4, age_max: 8 })} />);
  expect(screen.getByText('Gratuit')).toBeTruthy();
  expect(screen.getByText('4-8 ans')).toBeTruthy();
  expect(screen.getByText('de 10h00 à 12h00')).toBeTruthy();
});

it('shows Mairie badge when is_municipal', async () => {
  await render(<EventCard event={makeEvent({ is_municipal: true })} />);
  expect(screen.getByText('Mairie')).toBeTruthy();
});

it('treats an adult max age (99) as no maximum', async () => {
  await render(<EventCard event={makeEvent({ age_min: 8, age_max: 99 })} />);
  expect(screen.getByText('Dès 8 ans')).toBeTruthy();
});

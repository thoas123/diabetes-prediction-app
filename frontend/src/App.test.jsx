import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './main.jsx';
import api from './api';

beforeEach(() => { localStorage.clear(); window.history.pushState({}, '', '/'); });
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

describe('landing page', () => {
  it('explains the educational purpose and links to sign up', () => {
    render(<App/>);
    expect(screen.getByRole('heading', { name: /make health data easier to understand/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /try the screening form/i })).toBeInTheDocument();
    expect(screen.getByText(/never a diagnosis/i)).toBeInTheDocument();
  });

  it('shows accessible sign-in and registration forms', () => {
    render(<App/>);
    fireEvent.click(screen.getByRole('link', { name: /sign in/i }));
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveAttribute('type', 'email');
    fireEvent.click(screen.getByRole('link', { name: /create an account/i }));
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toHaveAttribute('minLength', '8');
  });

  it('keeps the privacy page public and explains stored data', () => {
    render(<App/>);
    fireEvent.click(screen.getByRole('link', { name: /privacy & data handling/i }));
    expect(screen.getByRole('heading', { name: /use this demo with care/i })).toBeInTheDocument();
    expect(screen.getByText(/one-way argon2 password hash/i)).toBeInTheDocument();
  });

  it('signs in and loads real dashboard fields through the API client', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ data: {
      access_token: 'test-token',
      user: { id: 3, email: 'person@example.org', full_name: 'Example Person', role: 'user' },
    } });
    vi.spyOn(api, 'get').mockResolvedValue({ data: {
      total_predictions: 2, positive_screening_signals: 1, lower_screening_signals: 1,
      latest_prediction: null,
    } });
    render(<App/>);
    fireEvent.click(screen.getByRole('link', { name: /sign in/i }));
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'person@example.org' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(screen.getByText('Total screenings')).toBeInTheDocument());
    expect(screen.getByText('Total screenings').parentElement).toHaveTextContent('2');
    expect(localStorage.getItem('screening_token')).toBe('test-token');
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';

describe('PRISMEX App', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
  });

  it('renders core sections with an empty initial queue', () => {
    render(<App />);
    expect(screen.getByText(/Change format\./i)).toBeInTheDocument();
    expect(screen.getByText('Conversion workspace')).toBeInTheDocument();
    expect(screen.getByText('0 FILES IN QUEUE')).toBeInTheDocument();
    expect(
      screen.getByText('No files selected. Choose files to build your queue.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Convert files →' })
    ).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Clear queue' })
    ).not.toBeInTheDocument();
  });

  it('switches categories without populating sample files', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(screen.getByText('0 FILES IN QUEUE')).toBeInTheDocument();
    expect(
      screen.getByText('Select documents to convert locally')
    ).toBeInTheDocument();
  });

  it('toggles theme and persists preference', () => {
    render(<App />);
    const toggle = screen.getByRole('button', {
      name: /Switch to light theme/i,
    });
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('prismex-theme')).toBe('light');
  });

  it('shows More Tools menu with Gravipress link and current Prismex item', () => {
    render(<App />);
    const toolsBtn = screen.getByRole('button', { name: /More Tools/i });
    fireEvent.click(toolsBtn);
    const gravipress = screen.getByRole('link', { name: /Gravipress/i });
    expect(gravipress).toHaveAttribute('href', 'https://gravipress.pages.dev/');
    expect(screen.getByText(/Current app/i)).toBeInTheDocument();
  });
});

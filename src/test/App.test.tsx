import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';

describe('PRISMEX App', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
  });

  it('renders core sections and initial sample queue', () => {
    render(<App />);
    expect(screen.getByText(/Change format\./i)).toBeInTheDocument();
    expect(screen.getByText('Conversion workspace')).toBeInTheDocument();
    expect(screen.getByText('landscape.png')).toBeInTheDocument();
    expect(screen.getByText('product-photo.jpg')).toBeInTheDocument();
    expect(screen.getByText('2 FILES IN QUEUE')).toBeInTheDocument();
  });

  it('switches categories and clears sample queue', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(screen.getByText('0 FILES IN QUEUE')).toBeInTheDocument();
    expect(
      screen.getByText('Select documents to preview conversion')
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

  it('removes an individual file from the queue', () => {
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove landscape.png' })
    );
    expect(screen.queryByText('landscape.png')).not.toBeInTheDocument();
    expect(screen.getByText('1 FILE IN QUEUE')).toBeInTheDocument();
  });
});

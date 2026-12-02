import { focusGeometry } from '@omniop/brand';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FocusMark } from './focus-mark';

describe('FocusMark', () => {
  it('is a named image when given a title', () => {
    render(<FocusMark title="Omniop" />);
    expect(screen.getByRole('img', { name: 'Omniop' })).toBeInTheDocument();
  });

  it('gives each circle its starting offset (concentric) for the entrance glide', () => {
    const { container } = render(<FocusMark animated />);
    const orbs = container.querySelectorAll<SVGCircleElement>('.focus-orb');
    const { circles } = focusGeometry('mark');
    orbs.forEach((orb, index) => {
      const circle = circles[index];
      if (!circle) throw new Error('missing circle');
      expect(orb.style.getPropertyValue('--sx')).toBe(`${Number((32 - circle.cx).toFixed(3))}px`);
      expect(orb.style.getPropertyValue('--sy')).toBe(`${Number((32 - circle.cy).toFixed(3))}px`);
    });
  });
});

import { LOCKUP } from '@omniop/brand';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LensLockup, LensMark } from './lens-mark';

describe('LensMark', () => {
  it('is a named image when given a title, decorative otherwise', () => {
    render(<LensMark title="Omniop" />);
    expect(screen.getByRole('img', { name: 'Omniop' })).toBeInTheDocument();
    const { container } = render(<LensMark />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws the disc and the mint lens', () => {
    const { container } = render(<LensMark />);
    expect(container.querySelector('.lens-disc')).toHaveAttribute('r', '26');
    expect(container.querySelector('.lens-drop')).toHaveAttribute('r', '10');
  });
});

describe('LensLockup', () => {
  it('uses the generated wordmark layout with the lens as the mark', () => {
    const { container } = render(<LensLockup />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', LOCKUP.viewBox);
    expect(container.querySelector('.lens-disc')).not.toBeNull();
    expect(container.querySelector('path')).toHaveAttribute('d', LOCKUP.wordmarkPath);
  });
});

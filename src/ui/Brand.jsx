import { ChartNoAxesColumnIncreasing } from 'lucide-react'

export default function Brand({ className = '' }) {
  return <a className={'brand ' + className} href="/">
    <span className="product-mark"><ChartNoAxesColumnIncreasing size={21} strokeWidth={2.6} aria-hidden="true" /></span>
    <span>Classroom<span className="brand-accent"> Poll</span></span>
  </a>
}

import s from './card-orders.module.css'

export default function Loading() {
  return <p role="status" className={s.notice}>Loading card orders…</p>
}

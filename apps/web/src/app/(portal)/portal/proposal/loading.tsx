import s from './page.module.css'

export default function PortalProposalLoading() {
  return (
    <main id="main" className={s.page} aria-busy="true">
      <div className={s.wrap}>
        <p role="status" className={s.empty}>Opening your proposal</p>
        <div className={s.skeleton} />
      </div>
    </main>
  )
}

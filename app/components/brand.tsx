import Link from "next/link"

export function Brand({ large = false }: { large?: boolean }) {
  const content = <><img src="/icon.svg" width={large ? 126 : 39} height={large ? 140 : 44} alt="" /><span>DocLife</span></>
  return large ? <div className="brand brand-large">{content}</div> : <Link href="/" className="brand">{content}</Link>
}

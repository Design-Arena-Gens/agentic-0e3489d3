import dynamic from "next/dynamic";

const FaceReader = dynamic(() => import("../components/FaceReader"), {
  ssr: false,
  loading: () => <p>Loading face reader…</p>,
});

export default function Page() {
  return <FaceReader />;
}

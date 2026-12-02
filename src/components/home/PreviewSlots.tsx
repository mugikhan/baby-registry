import { Placeholder } from "@/components/home/Placeholder";

const THREE = [0, 1, 2];

export function PreviewList() {
  return (
    <ul className="grid grid-cols-1 gap-3.5 min-[720px]:grid-cols-2">
      {THREE.map((slot) => (
        <li key={slot} className="rounded-[10px] bg-sand p-4">
          <Placeholder>Item name</Placeholder>
        </li>
      ))}
    </ul>
  );
}

export function PreviewSuggest() {
  return (
    <section className="flex flex-col gap-3 rounded-[10px] bg-sand p-5">
      <h2 className="text-[20px] font-bold text-ink">Know a gift we missed?</h2>
      <span className="inline-flex min-h-12 w-fit items-center rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean">
        Suggest a gift
      </span>
    </section>
  );
}

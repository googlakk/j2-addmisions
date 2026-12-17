export default function Forbidden() {
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Нет доступа</h1>
      <p className="mt-2 text-muted">У вашей роли нет прав на этот раздел. Если это ошибка, обратитесь к администратору.</p>
    </div>
  );
}

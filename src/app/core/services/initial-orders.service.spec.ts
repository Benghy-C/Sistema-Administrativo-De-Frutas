import { InitialOrdersService } from './initial-orders.service';

describe('Pedidos de la carga inicial', () => {
  it('entrega los datos una sola vez y solo para la misma sesión y filtros', () => {
    const service = new InitialOrdersService();
    service.save('token', { date: '2026-10-06', rows: [{ id: 23 }] });
    expect(service.take('otro', 0, '2026-10-06', '2026-10-06')).toBeNull();
    service.save('token', { date: '2026-10-06', rows: [{ id: 23 }] });
    expect(service.take('token', 1, '2026-10-06', '2026-10-06')).toBeNull();
    service.save('token', { date: '2026-10-06', rows: [{ id: 23 }] });
    expect(service.take('token', 0, '2026-10-06', '2026-10-06')).toEqual([{ id: 23 }]);
    expect(service.take('token', 0, '2026-10-06', '2026-10-06')).toBeNull();
  });

  it('descarta datos vencidos y datos de una sesión cerrada', () => {
    const service = new InitialOrdersService();
    const clock = vi.spyOn(Date, 'now');
    clock.mockReturnValue(1000);
    service.save('token', { date: '2026-10-06', rows: [] });
    clock.mockReturnValue(7000);
    expect(service.take('token', 0, '2026-10-06', '2026-10-06')).toBeNull();
    service.save('token', { date: '2026-10-06', rows: [] });
    service.clear();
    expect(service.take('token', 0, '2026-10-06', '2026-10-06')).toBeNull();
    clock.mockRestore();
  });
});

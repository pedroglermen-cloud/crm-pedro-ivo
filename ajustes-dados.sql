-- Rode uma vez, depois de exportar um backup
update leads set probabilidade = 100 where status in ('Fechado','Pós-Venda');
update leads set probabilidade = 0 where status = 'Cancelado';
update leads set cidade = upper(translate(trim(cidade),'áàâãéêíóôõúÁÀÂÃÉÊÍÓÔÕÚ','aaaaeeiooouAAAAEEIOOOU'));
update prospeccoes set cidade = upper(translate(trim(cidade),'áàâãéêíóôõúÁÀÂÃÉÊÍÓÔÕÚ','aaaaeeiooouAAAAEEIOOOU'));

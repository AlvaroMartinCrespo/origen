insert into public.topics(slug, name, description) values
	('ciencia', 'Ciencia', 'Investigacion, descubrimientos y sus implicaciones.'),
	('tecnologia', 'Tecnologia', 'Herramientas, innovacion y cambios digitales.'),
	('espacio', 'Espacio', 'Exploracion espacial, astronomia y nuevas misiones.')
on conflict(slug) do nothing;

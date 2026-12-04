import unittest
from prepare_centroids import EXPECTED, extract_centroids, sql_batch


def row(city='Example', lat='35.0', lng='-80.0', population='100', zips='28202', city_id='1'):
    values=['1',city,city,'NC','North Carolina','00000','Example',lat,lng,population,'1','shape','f','t','America/New_York','1',zips,city_id,r'\N',r'\N',r'\N']
    return '\t'.join(values)+'\n'


def dump(*rows):
    return ['COPY public.users (email, password) FROM stdin;\n','private@example.test\tprivate-value\n',r'\.'+'\n',
            'COPY public.us_cities ('+', '.join(EXPECTED)+') FROM stdin;\n',*rows,r'\.'+'\n']


class ReferenceTests(unittest.TestCase):
    def test_only_reference_and_deterministic_largest_city(self):
        values,cities=extract_centroids(dump(row(population='50',city_id='5'),row(city='Bigger',population='100',city_id='9'),row(city='Tie Winner',population='100',city_id='2')))
        self.assertEqual(cities,3)
        self.assertEqual(values[0]['source_city'],'Tie Winner')
        self.assertNotIn('private',str(values))
        reversed_values,_=extract_centroids(dump(row(city='Tie Winner',population='100',city_id='2'),row(city='Bigger',population='100',city_id='9'),row(population='50',city_id='5')))
        self.assertEqual(values,reversed_values)

    def test_fails_closed_on_incomplete_schema_and_coordinates(self):
        for source in [dump(row(lat='nan')),dump(row(lng='181')),dump(row(zips='BAD')),dump(row())[:-1],['COPY public.us_cities (id) FROM stdin;\n']]:
            with self.assertRaises(ValueError): extract_centroids(source)

    def test_sql_quotes_city_and_emits_only_private_table(self):
        values,_=extract_centroids(dump(row(city="O'Fallon",zips='28202 28203')))
        sql=sql_batch(values)
        self.assertIn("O''Fallon",sql)
        self.assertIn('insert into render_directory_private.postal_centroids',sql)
        self.assertNotIn('public.users',sql)
        self.assertEqual(len(values),2)


if __name__=='__main__': unittest.main()

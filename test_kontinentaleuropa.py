"""Data-contract regressions: sparse curves, market products, signs and missing data."""
import unittest
from kontinentaleuropa_abrufen import parse, epoch
from kontinentaleuropa_aufbereiten import combine, ratio

LO=epoch('2025-07-01T00:00:00Z');HI=LO+3600
def document(series):return ('<Publication_MarketDocument>'+series+'</Publication_MarketDocument>').encode()
def series(points,extra='',curve='A03',resolution='PT15M'):
    return f'''<TimeSeries><businessType>A19</businessType>{extra}<curveType>{curve}</curveType>
    <Period><timeInterval><start>2025-07-01T00:00Z</start><end>2025-07-01T01:00Z</end></timeInterval>
    <resolution>{resolution}</resolution>{points}</Period></TimeSeries>'''
def point(position,amount,field='quantity',category=None):
    return f'<Point><position>{position}</position><{field}>{amount}</{field}>'+(
        f'<imbalance_Price.category>{category}</imbalance_Price.category>' if category else '')+'</Point>'

class DataContracts(unittest.TestCase):
    def test_sparse_A03_is_constant_only_within_declared_period(self):
        data=parse(document(series(point(1,100)+point(3,200))), 'load',LO,HI)['data']['load']
        self.assertEqual(list(data.values()),[100,100,200,200])
        self.assertNotIn('2025-07-01T01:00:00Z',data)
    def test_sparse_A01_has_missing_observations(self):
        data=parse(document(series(point(1,100)+point(3,200),curve='A01')), 'load',LO,HI)['data']['load']
        self.assertEqual(len(data),2)
        self.assertNotIn('2025-07-01T00:15:00Z',data)
    def test_hourly_energy_is_converted_before_quarter_hour_expansion(self):
        data=parse(document(series(point(1,25),'<quantity_Measure_Unit.name>MWH</quantity_Measure_Unit.name><flowDirection.direction>A01</flowDirection.direction>',resolution='PT60M')),'imbalance',LO,HI)['data']['imbalance_A01']
        self.assertEqual(list(data.values()),[25]*4)
    def test_quarter_hour_energy_becomes_mean_MW(self):
        data=parse(document(series(point(1,25),'<quantity_Measure_Unit.name>MWH</quantity_Measure_Unit.name><flowDirection.direction>A02</flowDirection.direction>')),'imbalance',LO,HI)['data']['imbalance_A02']
        self.assertEqual(list(data.values()),[100]*4)
    def test_two_imbalance_price_categories_do_not_overwrite(self):
        a=series(point(1,40,'imbalance_Price.amount','A04'))
        b=series(point(1,100,'imbalance_Price.amount','A05'))
        data=parse(document(a+b),'balancing_price',LO,HI)['data']
        self.assertEqual(list(data['balancing_price_A04'].values()),[40]*4)
        self.assertEqual(list(data['balancing_price_A05'].values()),[100]*4)
    def test_intraday_price_and_secondary_auction_are_excluded(self):
        a=series(point(1,40,'price.amount'),'<contract_MarketAgreement.type>A01</contract_MarketAgreement.type>')
        b=series(point(1,100,'price.amount'),'<contract_MarketAgreement.type>A07</contract_MarketAgreement.type>')
        c=series(point(1,200,'price.amount'),'<contract_MarketAgreement.type>A01</contract_MarketAgreement.type><classificationSequence_AttributeInstanceComponent.position>2</classificationSequence_AttributeInstanceComponent.position>')
        data=parse(document(a+b+c),'price',LO,HI)['data']['price']
        self.assertEqual(list(data.values()),[40]*4)
    def test_generation_excludes_consumption(self):
        psr='<MktPSRType><psrType>B10</psrType></MktPSRType>'
        a=series(point(1,100),psr+'<inBiddingZone_Domain.mRID>X</inBiddingZone_Domain.mRID>')
        b=series(point(1,900),psr+'<outBiddingZone_Domain.mRID>X</outBiddingZone_Domain.mRID>')
        self.assertEqual(list(parse(document(a+b),'generation',LO,HI)['data']['B10'].values()),[100]*4)
    def test_sum_has_gap_instead_of_changing_geography(self):
        self.assertEqual(combine([{'a':10,'b':20},{'a':5}]),{'a':15})
        self.assertEqual(combine([]),{})
    def test_share_uses_sums_not_national_mean(self):
        power=combine([{'a':10},{'a':90}]);load=combine([{'a':20},{'a':900}])
        self.assertAlmostEqual(ratio(power,load)['a'],10000/920)
        self.assertNotAlmostEqual(ratio(power,load)['a'],30)

if __name__=='__main__':unittest.main()

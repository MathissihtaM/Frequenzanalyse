"""Data-contract checks for fixed-interval, paired analysis examples."""
import unittest
import numpy as np
import beispiele_aufbereiten as b

class ExampleMethods(unittest.TestCase):
 def test_hour_means_require_coverage_and_never_fill_missing_intervals(self):
  self.assertEqual(b.hourly({0:10,900:20,1800:30},900),{})
  self.assertEqual(b.hourly({0:10,900:20,1800:30,2700:40},900),{0:25})
  self.assertEqual(b.hourly({i*60:float(i) for i in range(57)},60),{0:28})
  self.assertEqual(b.hourly({i*60:float(i) for i in range(56)},60),{})

 def test_overlapping_native_intervals_are_rejected(self):
  with self.assertRaises(ValueError):b.hourly({0:1,60:2,120:3},3600)

 def test_differences_do_not_jump_over_a_gap(self):
  self.assertEqual(b.difference({0:1,3600:5,10800:50,14400:51}),{3600:4,14400:1})

 def test_linear_hour_ramp_has_no_remaining_unrest(self):
  data={i*60:50+(i*0.001) for i in range(60)}
  target=b.frequency(data)
  self.assertAlmostEqual(target['level'][0],29.5)
  self.assertLess(target['unrest'][0],1e-10)

 def test_twoway_control_removes_clock_and_individual_day_effects(self):
  days=np.repeat(np.arange(12),24);slots=np.tile(np.arange(24),12)
  x=slots*100+days*4+np.sin(np.arange(288))
  result=b.adjust(x,slots,days,'within_day')
  self.assertTrue(all(abs(result[slots==s].mean())<1e-8 for s in range(24)))
  self.assertTrue(all(abs(result[days==d].mean())<1e-8 for d in range(12)))

 def test_pairing_is_identical_and_enforces_period_and_daylight(self):
  period=('test','Test','2026-07-01T00:00Z','2026-07-02T00:00Z')
  start=b.epoch(period[2]);x={start+i*3600:i for i in range(24)};y={t:v*2 for t,v in x.items()};del y[start+8*3600]
  ts,a,c,s,d=b.paired(x,y,period,True)
  self.assertTrue(all(6<=b.datetime.fromtimestamp(int(t),b.BERLIN).hour<20 for t in ts))
  self.assertEqual(len(ts),13);np.testing.assert_equal(c,2*a)

 def test_bootstrap_refits_day_profiles_and_is_reproducible(self):
  rng=np.random.default_rng(42);d=np.repeat(np.arange(10),24);s=np.tile(np.arange(24),10)
  x=s*100+rng.normal(size=240);y=s*300+3*(x-s*100)
  interval=b.bootstrap_profile(x,y,s,d,100)
  self.assertGreater(interval[0],.999999)
  self.assertEqual(interval,b.bootstrap_profile(x,y,s,d,100))

 def test_controls_remove_known_nuisance_without_changing_shared_sample(self):
  rng=np.random.default_rng(42);d=np.repeat(np.arange(12),24);s=np.tile(np.arange(24),12)
  nuisance=rng.normal(size=288);signal=rng.normal(size=288)
  x=signal+3*nuisance+s*2+d*3;y=signal*2-4*nuisance+s*4+d*2
  a,c=b.control_residuals(x,y,s,d,[nuisance])
  self.assertEqual(len(a),len(x));self.assertGreater(b.corr(a,c),.999999)

if __name__=='__main__':unittest.main()
